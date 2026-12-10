import { createHash } from 'node:crypto';
import type { Insight } from './coordination-engine.js';
import { AuthError } from './auth/security.js';
export const actions: Record<string, string> = { R01: 'REMIND_RSVP', R02: 'REVIEW_INVITATION', R03: 'REMIND_RSVP', R04: 'REVIEW_DATE_OPTIONS', R05: 'REVIEW_BUDGET_OPTIONS', R06: 'REVIEW_ACTIVITY_OPTIONS', R07: 'REMIND_POLL', R08: 'REVIEW_OVERDUE_POLL' };
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function evidenceKey(i: Insight) { const { evaluatedAt, ...stable } = i; return hash(stable); }
export function contextFor(insights: Insight[], evaluatedAt: string) {
  const evidence = insights.map((i, n) => ({ ref: `e${n + 1}`, rule: i.rule, action: actions[i.rule], urgency: i.severity,
    counts: { affected: i.evidence.affected, eligible: i.evidence.eligible, responded: i.evidence.responded, thresholdPercent: i.evidence.thresholdPercent },
    startsAt: i.evidence.startsAt, deadline: i.evidence.deadline,
    options: i.evidence.options?.map((o, j) => ({ ref: `o${j + 1}`, count: o.count, amountMinor: o.amountMinor, currency: o.currency })) }));
  const context = { evaluatedAt, fingerprint: hash(evidence), evidence };
  if (Buffer.byteLength(JSON.stringify(context)) > 65536) throw new AuthError(422, 'Recommendation context exceeds limits');
  return context;
}
export type Context = ReturnType<typeof contextFor>;
export interface RecommendationProvider { name: string; model: string; generate(context: Context, signal: AbortSignal): Promise<string> }
export const localProvider: RecommendationProvider = { name: 'local-test', model: 'deterministic-fixture-v1',
  async generate(context) { return JSON.stringify(context.evidence.slice(0, 5).map(e => ({ evidenceRefs: [e.ref], action: e.action,
    summary: `Review ${e.action.toLowerCase().replaceAll('_', ' ')}`, rationale: `Deterministic test suggestion based on ${e.rule}; review the supporting counts before deciding.` }))); } };
export function configuredProvider(): RecommendationProvider | undefined {
  const mode = process.env.RECOMMENDATION_PROVIDER ?? 'disabled';
  if (mode === 'disabled') return;
  if (mode === 'local-test' && process.env.NODE_ENV !== 'production') return localProvider;
  throw new AuthError(503, 'Recommendation provider configuration is unavailable');
}
export class ProviderFailure extends Error {
  constructor(public readonly kind: 'refusal' | 'rate-limit' | 'unavailable') { super(kind); }
}
export type Proposal = { evidenceRefs: string[]; action: string; summary: string; rationale: string; messageDraft?: string };
export function validateOutput(raw: string, context: Context): Proposal[] {
  const invalid = (): never => { throw new AuthError(502, 'Recommendation provider returned invalid output'); };
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 20000) invalid();
  let value: unknown; try { value = JSON.parse(raw); } catch { invalid(); }
  if (!Array.isArray(value) || value.length > 5) invalid();
  const seen = new Set<string>();
  for (const p of value as any[]) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).some(k => !['evidenceRefs','action','summary','rationale','messageDraft'].includes(k))) invalid();
    if (!Array.isArray(p.evidenceRefs) || !p.evidenceRefs.length || p.evidenceRefs.length > 8 || new Set(p.evidenceRefs).size !== p.evidenceRefs.length) invalid();
    for (const ref of p.evidenceRefs) if (!context.evidence.some(e => e.ref === ref && e.action === p.action)) invalid();
    for (const [key, max] of [['summary', 300], ['rationale', 1000], ['messageDraft', 2000]] as const) {
      if (key === 'messageDraft' && p[key] === undefined) continue;
      if (typeof p[key] !== 'string' || !p[key].trim() || p[key].length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(p[key])) invalid();
    }
    const key = JSON.stringify([p.action, [...p.evidenceRefs].sort()]); if (seen.has(key)) invalid(); seen.add(key);
  }
  return value as Proposal[];
}
export async function generate(provider: RecommendationProvider, context: Context, timeoutMs = 20000) {
  const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([Promise.resolve().then(() => provider.generate(context, controller.signal)), new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new AuthError(504, 'Recommendation provider timed out')); }, timeoutMs);
    })]);
    return validateOutput(raw, context);
  } catch (e) {
    if (e instanceof ProviderFailure) throw new AuthError(e.kind === 'rate-limit' ? 429 : 503, e.kind === 'refusal' ? 'Recommendation provider declined the request' : e.kind === 'rate-limit' ? 'Recommendation provider rate limited; try later' : 'Recommendation provider unavailable');
    if (e instanceof AuthError) throw e; throw new AuthError(503, 'Recommendation provider unavailable or refused the request'); }
  finally { clearTimeout(timer); controller.abort(); }
}
export const fingerprint = hash;
