import { Router, type Request, type Response, type RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import type { Prisma, Recommendation } from '@prisma/client';
import { authenticate, requireOrganizer, type AuthOptions } from './auth/routes.js';
import { requireSameOrigin } from './auth/csrf.js';
import { AuthError, readAuthSettings } from './auth/security.js';
import { consumeRateLimit } from './auth/rate-limit.js';
import { getDatabase } from './database.js';
import { acquireCoordination } from './coordination.js';
import { configuredProvider, contextFor, evidenceKey, fingerprint, generate, type RecommendationProvider } from './recommendation-provider.js';
import type { Insight } from './coordination-engine.js';
export interface RecommendationOptions extends AuthOptions { recommendationProvider?: () => RecommendationProvider | undefined }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Evidence = { id: string; key: string; rule: string; reason: string; severity: string }[];
function fresh(row: Recommendation, insights: Insight[]) {
  const evidence = row.evidence as Evidence | null;
  return !!evidence?.length && evidence.every(e => insights.some(i => i.id === e.id && evidenceKey(i) === e.key));
}
export function createRecommendationsRouter(options: RecommendationOptions = {}) {
  const router = Router(); const database = options.database ?? getDatabase;
  const settings = options.settings ?? readAuthSettings;
  const provider = options.recommendationProvider ?? configuredProvider;
  const action = (fn: (req: Request, res: Response) => Promise<void>): RequestHandler => (req, res, next) => { fn(req, res).catch(next); };
  const guard = [requireOrganizer(options), requireSameOrigin(settings)];
  const check = (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (!uuid.test(req.params.eventId)) throw new AuthError(404, 'Event not found');
    if (Object.keys(req.query).some(key => req.method !== 'GET' || key !== 'cursor')) throw new AuthError(400, 'Unsupported recommendation filter');
    return { eventId: req.params.eventId.toLowerCase(), organizerId: res.locals.organizer.id as string };
  };
  async function lock(tx: Prisma.TransactionClient, eventId: string, organizerId: string, active = true) {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId}::uuid AND "organizerId" = ${organizerId}::uuid FOR UPDATE`;
    const event = await tx.event.findFirst({ where: { id: eventId, organizerId } });
    if (!event) throw new AuthError(404, 'Event not found');
    if (active && (event.status !== 'OPEN' || (event.endsAt && event.endsAt <= new Date()))) throw new AuthError(409, 'Only active open events support recommendations');
    return event;
  }
  router.get('/:eventId/recommendations', ...guard, action(async (req, res) => {
    const { eventId, organizerId } = check(req, res);
    const cursor = req.query.cursor;
    if (cursor !== undefined && (typeof cursor !== 'string' || !uuid.test(cursor))) throw new AuthError(400, 'Invalid recommendation cursor');
    const result = await database().$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const snapshot = await acquireCoordination(tx, eventId, organizerId);
      const anchor = cursor === undefined ? null : await tx.recommendation.findFirst({ where: { id: cursor as string, eventId }, select: { id: true, createdAt: true } });
      if (cursor !== undefined && !anchor) throw new AuthError(400, 'Invalid recommendation cursor');
      const rows = await tx.recommendation.findMany({ where: { eventId, ...(anchor ? { OR: [
        { createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } },
      ] } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 101 });
      return { recommendations: rows.slice(0, 100).map(row => ({ ...row, stale: !fresh(row, snapshot.insights) })),
        nextCursor: rows.length > 100 ? rows[99].id : null };
    }, { isolationLevel: 'RepeatableRead', timeout: 10000 });
    let mode = 'disabled'; try { mode = provider()?.name ?? mode; } catch { mode = 'unavailable'; }
    res.json({ ...result, provider: mode, limit: 100 });
  }));
  router.post('/:eventId/recommendations/generate', ...guard, action(async (req, res) => {
    const { eventId, organizerId } = check(req, res);
    if (Object.keys(req.body).length) throw new AuthError(400, 'Use an empty JSON object');
    const db = database(); const lease = randomUUID();
    // Ownership is checked before consuming a rate bucket or exposing provider state.
    await db.$transaction(tx => lock(tx, eventId, organizerId));
    const adapter = provider(); if (!adapter) throw new AuthError(503, 'Recommendation generation is disabled');
    await consumeRateLimit(db, 'recommendation.generate', organizerId, eventId, { ip: 20, account: 5, windowMs: 3600000 });
    await db.$transaction(async tx => {
      const event = await lock(tx, eventId, organizerId);
      await authenticate(req, tx, settings());
      if (event.recommendationLeaseUntil && event.recommendationLeaseUntil > new Date()) throw new AuthError(409, 'Recommendation generation already in progress');
      await tx.event.update({ where: { id: eventId }, data: { recommendationLease: lease, recommendationLeaseUntil: new Date(Date.now() + 60000) } });
    });
    try {
      const initial = await db.$transaction(async tx => { await tx.$executeRaw`SET TRANSACTION READ ONLY`; return acquireCoordination(tx, eventId, organizerId); }, { isolationLevel: 'RepeatableRead', timeout: 10000 });
      const context = contextFor(initial.insights, initial.evaluatedAt);
      const proposals = initial.insights.length ? await generate(adapter, context) : [];
      const result = await db.$transaction(async tx => {
        const event = await lock(tx, eventId, organizerId);
        // Recheck session after the provider call; no external call occurs while holding this lock.
        const user = await authenticate(req, tx, settings()); if (user.id !== organizerId) throw new AuthError(401, 'Sign in to continue');
        if (event.recommendationLease !== lease || !event.recommendationLeaseUntil || event.recommendationLeaseUntil <= new Date()) throw new AuthError(409, 'Generation lease expired; retry');
        const current = await acquireCoordination(tx, eventId, organizerId);
        const rows: Recommendation[] = [];
        for (const proposal of proposals) {
          const evidence: Evidence = proposal.evidenceRefs.map(ref => {
            const i = initial.insights[context.evidence.findIndex(e => e.ref === ref)];
            if (!current.insights.some(c => c.id === i.id && evidenceKey(c) === evidenceKey(i))) throw new AuthError(409, 'Coordination evidence changed; refresh and retry');
            return { id: i.id, key: evidenceKey(i), rule: i.rule, reason: i.reason, severity: i.severity };
          }).sort((a,b) => a.id.localeCompare(b.id));
          const key = fingerprint([eventId, proposal.action, evidence.map(e => [e.id, e.key])]);
          const existing = await tx.recommendation.findUnique({ where: { pendingKey: key } });
          if (existing) { rows.push(existing); continue; }
          const row = await tx.recommendation.create({ data: { eventId, source: 'AI', summary: proposal.summary, rationale: proposal.rationale,
            messageDraft: proposal.messageDraft, actionCategory: proposal.action, evidence, evidenceKey: key, pendingKey: key, provider: adapter.name, model: adapter.model } });
          await tx.auditEntry.create({ data: { eventId, actorUserId: organizerId, action: 'recommendation.generate', entityType: 'Recommendation', entityId: row.id } }); rows.push(row);
        }
        await tx.event.update({ where: { id: eventId }, data: { recommendationLease: null, recommendationLeaseUntil: null } });
        return rows;
      }, { timeout: 10000 });
      res.json({ recommendations: result });
    } finally {
      // Fenced release cannot clear a replacement worker's lease.
      await db.event.updateMany({ where: { id: eventId, recommendationLease: lease }, data: { recommendationLease: null, recommendationLeaseUntil: null } });
    }
  }));
  for (const [verb, status] of [['approve','APPROVED'], ['dismiss','DISMISSED']] as const) {
    router.post(`/:eventId/recommendations/:recommendationId/${verb}`, ...guard, action(async (req, res) => {
      const { eventId, organizerId } = check(req, res);
      if (!uuid.test(req.params.recommendationId)) throw new AuthError(404, 'Recommendation not found');
      if (Object.keys(req.body).length !== 1 || !Number.isSafeInteger(req.body.version) || req.body.version < 0) throw new AuthError(400, 'Provide the current version');
      const row = await database().$transaction(async tx => {
        await lock(tx, eventId, organizerId, verb === 'approve');
        await authenticate(req, tx, settings());
        const current = await tx.recommendation.findFirst({ where: { id: req.params.recommendationId, eventId } });
        if (!current) throw new AuthError(404, 'Recommendation not found');
        if (current.status === status && current.version === req.body.version + 1) return current;
        if (current.status !== 'PENDING' || current.version !== req.body.version) throw new AuthError(409, 'Recommendation decision changed; refresh');
        if (verb === 'approve' && !fresh(current, (await acquireCoordination(tx, eventId, organizerId)).insights)) throw new AuthError(409, 'Recommendation evidence is stale; generate again');
        const changed = await tx.recommendation.updateMany({ where: { id: current.id, status: 'PENDING', version: req.body.version }, data: { status, decidedAt: new Date(), decidedById: organizerId, version: { increment: 1 }, pendingKey: null } });
        if (changed.count !== 1) throw new AuthError(409, 'Recommendation decision changed; refresh');
        await tx.auditEntry.create({ data: { eventId, actorUserId: organizerId, action: `recommendation.${verb}`, entityType: 'Recommendation', entityId: current.id } });
        return tx.recommendation.findUniqueOrThrow({ where: { id: current.id } });
      }, { timeout: 10000 });
      res.json({ recommendation: row });
    }));
  }
  return router;
}
