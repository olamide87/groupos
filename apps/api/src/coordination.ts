import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { requireOrganizer, type AuthOptions } from './auth/routes.js';
import { AuthError } from './auth/security.js';
import { getDatabase } from './database.js';
import { evaluateCoordination, type Snapshot } from './coordination-engine.js';

export function createCoordinationRouter(options: AuthOptions = {}) {
  const router = Router();
  router.get('/:eventId/coordination', requireOrganizer(options), async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    try {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.eventId)) throw new AuthError(404, 'Event not found');
      if (Object.keys(req.query).length) throw new AuthError(400, 'Unsupported coordination filter');
      const result = await (options.database ?? getDatabase)().$transaction(async tx => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        return acquireCoordination(tx, req.params.eventId, res.locals.organizer.id);
      }, { isolationLevel: 'RepeatableRead', timeout: 10000 });
      res.json(result);
    } catch (error) { next(error); }
  });
  return router;
}

// Caller supplies either a read-only repeatable-read transaction or the shared event write lock.
export async function acquireCoordination(tx: Prisma.TransactionClient, eventId: string, organizerId: string) {
  const event = await tx.event.findFirst({ where: { id: eventId, organizerId: organizerId },
    select: { id: true, status: true, startsAt: true, endsAt: true } });
  if (!event) throw new AuthError(404, 'Event not found');
  const at = new Date();
  if (event.status !== 'OPEN' || (event.endsAt && event.endsAt <= at))
    return { eventId: event.id, evaluatedAt: at.toISOString(), insights: [] };
  const participants = await tx.participant.findMany({ where: { eventId: event.id }, take: 201,
    select: { id: true, rsvp: { select: { response: true } } } });
  const invitations = await tx.invitationToken.findMany({ where: { eventId: event.id }, take: 2001,
    select: { participantId: true, expiresAt: true, revokedAt: true, acceptedAt: true, session: { select: { expiresAt: true } } } });
  const polls = await tx.poll.findMany({ where: { eventId: event.id }, take: 51,
    select: { id: true, question: true, kind: true, status: true, createdAt: true, closesAt: true,
      options: { take: 21, select: { id: true, label: true, amountMinor: true, currency: true } } } });
  const ballots = await tx.pollBallot.findMany({ where: { eventId: event.id }, take: 10001, select: { participantId: true, pollId: true } });
  const votes = await tx.vote.findMany({ where: { eventId: event.id }, take: 200001, select: { participantId: true, pollId: true, optionId: true } });
  if (participants.length > 200 || invitations.length > 2000 || polls.length > 50 || polls.some(p => p.options.length > 20)
      || ballots.length > 10000 || votes.length > 200000) throw new AuthError(422, 'Event exceeds coordination snapshot limits');
  const invitationsByParticipant = new Map<string | null, typeof invitations>();
  for (const invitation of invitations) {
    const links = invitationsByParticipant.get(invitation.participantId) ?? [];
    links.push(invitation); invitationsByParticipant.set(invitation.participantId, links);
  }
  const ballotsByPoll = new Map<string, Map<string, string[]>>();
  const selections = (pollId: string, participantId: string) => {
    let respondents = ballotsByPoll.get(pollId);
    if (!respondents) { respondents = new Map(); ballotsByPoll.set(pollId, respondents); }
    let optionIds = respondents.get(participantId);
    if (!optionIds) { optionIds = []; respondents.set(participantId, optionIds); }
    return optionIds;
  };
  // Preserve explicit empty ballots, then include legacy selections without a ballot row.
  for (const ballot of ballots) selections(ballot.pollId, ballot.participantId);
  for (const vote of votes) selections(vote.pollId, vote.participantId).push(vote.optionId);
  const snapshot: Snapshot = { ...event, participants: participants.map(p => {
    const links = invitationsByParticipant.get(p.id) ?? [];
    return { id: p.id, response: p.rsvp?.response ?? null, invited: links.length > 0,
      usableAccess: links.some(i => !i.revokedAt && i.expiresAt > at && (!i.acceptedAt || (i.session && i.session.expiresAt > at))) };
  }), polls: polls.map(p => ({ ...p,
    ballots: [...(ballotsByPoll.get(p.id) ?? [])].map(([participantId, optionIds]) => ({ participantId, optionIds })) })) };
  return { eventId: event.id, evaluatedAt: at.toISOString(), insights: evaluateCoordination(snapshot, at) };
}
