import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient, type Prisma } from '@prisma/client';
import { createApp } from '../src/app.js';
import { hashToken } from '../src/auth/security.js';
import { evaluateCoordination, type Snapshot } from '../src/coordination-engine.js';
const url = new URL(process.env.DATABASE_URL ?? '');
if (!/^groupos_test_[a-f0-9]{32}$/.test(process.env.GROUPOS_TEST_DATABASE ?? '') || url.pathname !== `/${process.env.GROUPOS_TEST_DATABASE}`) throw new Error('Use disposable database runner');
const db = new PrismaClient();
const app = createApp({ database: () => db, settings: () => ({ origin: 'http://coordination.example.test', secureCookies: false, recoveryKey: Buffer.alloc(32) }) });
let server: ReturnType<typeof app.listen>; let base: string;
before(async () => { server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolve => server.once('listening', resolve)); const address = server.address(); assert.ok(address && typeof address !== 'string'); base = `http://127.0.0.1:${address.port}/api/v1/events`; });
after(async () => { await new Promise<void>(resolve => server.close(() => resolve())); await db.$disconnect(); });
async function fixture() {
  const owner = await db.user.create({ data: { email: `${randomUUID()}@example.test`, name: 'Synthetic', passwordHash: 'synthetic-test-only' } });
  const token = randomBytes(32).toString('hex');
  await db.authSession.create({ data: { userId: owner.id, tokenHash: hashToken(token), authVersion: 0, expiresAt: new Date(Date.now() + 3600000) } });
  const event = await db.event.create({ data: { organizerId: owner.id, title: 'Coordination', status: 'OPEN' } });
  const p = await db.participant.create({ data: { eventId: event.id, displayName: 'Guest', email: 'private@example.test' } });
  const invitation = await db.invitationToken.create({ data: { eventId: event.id, participantId: p.id, tokenHash: hashToken(randomUUID()), expiresAt: new Date(Date.now() + 3600000) } });
  return { owner, event, p, invitation, token, cookie: `groupos_session=${token}` };
}
async function get(id: string, cookie = '') { const response = await fetch(`${base}/${id}/coordination`, { headers: { Cookie: cookie } }); return { status: response.status, body: await response.json() as any, headers: response.headers }; }
test('coordination API: only the owner can read; participant sessions and cross-account events are denied', async () => {
  const a = await fixture(); const b = await fixture();
  assert.equal((await get(a.event.id)).status, 401); assert.equal((await get(a.event.id, b.cookie)).status, 404);
  const token = randomBytes(32).toString('hex');
  await db.invitationToken.update({ where: { id: a.invitation.id }, data: { acceptedAt: new Date() } });
  await db.participantSession.create({ data: { invitationId: a.invitation.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60000) } });
  assert.equal((await get(a.event.id, `groupos_participant=${token}`)).status, 401);
  assert.equal((await get(randomUUID(), a.cookie)).status, 404);
  await db.authSession.update({ where: { tokenHash: hashToken(a.token) }, data: { expiresAt: new Date(0) } });
  assert.equal((await get(a.event.id, a.cookie)).status, 401);
});
test('coordination API: event-scoped, no secrets, no-store and read-only evaluation', async () => {
  const a = await fixture(); const b = await fixture();
  const counts = async () => [await db.recommendation.count(), await db.auditEntry.count(), await db.invitationToken.count(), await db.rsvp.count()];
  const before = await counts(); const result = await get(a.event.id, a.cookie);
  assert.equal(result.status, 200); assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.deepEqual(result.body.insights[0].participantIds, [a.p.id]);
  const serialized = JSON.stringify(result.body);
  for (const secret of [a.token, a.invitation.tokenHash, 'private@example.test', b.p.id, b.event.id, 'tokenHash', 'passwordHash']) assert.ok(!serialized.includes(secret));
  await get(a.event.id, a.cookie); assert.deepEqual(await counts(), before);
});
test('coordination API: expiry, revocation, accepted session expiry and replacement links follow access semantics', async () => {
  const f = await fixture(); const rule = async () => (await get(f.event.id, f.cookie)).body.insights[0].rule;
  assert.equal(await rule(), 'R01');
  await db.invitationToken.update({ where: { id: f.invitation.id }, data: { createdAt: new Date(Date.now() - 120000), expiresAt: new Date(Date.now() - 60000) } }); assert.equal(await rule(), 'R02');
  await db.invitationToken.update({ where: { id: f.invitation.id }, data: { expiresAt: new Date(Date.now() + 3600000), revokedAt: new Date() } }); assert.equal(await rule(), 'R02');
  const replacement = await db.invitationToken.create({ data: { eventId: f.event.id, participantId: f.p.id, tokenHash: hashToken(randomUUID()), expiresAt: new Date(Date.now() + 3600000) } });
  assert.equal(await rule(), 'R01');
  await db.invitationToken.update({ where: { id: replacement.id }, data: { acceptedAt: new Date() } }); assert.equal(await rule(), 'R02');
  await db.participantSession.create({ data: { invitationId: replacement.id, tokenHash: hashToken(randomUUID()), expiresAt: new Date(Date.now() + 60000) } }); assert.equal(await rule(), 'R01');
  await db.participantSession.update({ where: { invitationId: replacement.id }, data: { expiresAt: new Date(0) } }); assert.equal(await rule(), 'R02');
});
test('coordination API: current RSVP and ballots change derived insights without recommendations', async () => {
  const f = await fixture();
  assert.equal((await get(f.event.id, f.cookie)).body.insights.length, 1);
  await db.rsvp.create({ data: { participantId: f.p.id, response: 'YES' } });
  assert.deepEqual((await get(f.event.id, f.cookie)).body.insights, []);
  const poll = await db.poll.create({ data: { eventId: f.event.id, question: 'Availability', kind: 'DATE', createdAt: new Date(Date.now() - 3 * 86400000), options: { create: [{ label: 'A', position: 0 }, { label: 'B', position: 1 }] } } });
  assert.equal((await get(f.event.id, f.cookie)).body.insights[0].rule, 'R07');
  await db.pollBallot.create({ data: { pollId: poll.id, eventId: f.event.id, participantId: f.p.id } });
  assert.deepEqual((await get(f.event.id, f.cookie)).body.insights, []);
  await db.event.update({ where: { id: f.event.id }, data: { status: 'CANCELLED' } });
  assert.deepEqual((await get(f.event.id, f.cookie)).body.insights, []);
});
test('coordination API: oversized snapshots fail explicitly instead of reporting partial evidence', async () => {
  const f = await fixture(); await db.participant.createMany({ data: Array.from({ length: 200 }, () => ({ eventId: f.event.id, displayName: 'Synthetic' })) });
  const response = await get(f.event.id, f.cookie); assert.equal(response.status, 422); assert.equal(response.body.insights, undefined);
});

test('coordination API: indexed assembly preserves mixed ballots, historical invitations and poll isolation', async () => {
  const f = await fixture();
  const second = await db.participant.create({ data: { eventId: f.event.id, displayName: 'Second' } });
  await db.invitationToken.create({ data: { eventId: f.event.id, participantId: second.id, tokenHash: hashToken(randomUUID()), expiresAt: new Date(Date.now() + 3600000) } });
  await db.invitationToken.create({ data: { eventId: f.event.id, participantId: f.p.id, tokenHash: hashToken(randomUUID()), createdAt: new Date(Date.now() - 60000), expiresAt: new Date(Date.now() + 3600000), revokedAt: new Date() } });
  const polls: Prisma.PollGetPayload<{ include: { options: true } }>[] = [];
  for (let i = 0; i < 2; i++) polls.push(await db.poll.create({ data: { eventId: f.event.id, question: `Date ${i}`, kind: 'DATE',
    createdAt: new Date(Date.now() - 3 * 86400000), options: { create: [{ label: 'A', position: 0 }, { label: 'B', position: 1 }] } }, include: { options: { orderBy: { position: 'asc' } } } }));
  // First poll: a multi-select ballot and explicit none-available ballot.
  await db.pollBallot.createMany({ data: [f.p.id, second.id].map(participantId => ({ pollId: polls[0].id, eventId: f.event.id, participantId })) });
  await db.vote.createMany({ data: polls[0].options.map(option => ({ pollId: polls[0].id, eventId: f.event.id, participantId: f.p.id, optionId: option.id })) });
  // Second poll: legacy selections without PollBallot rows share one common option.
  await db.vote.createMany({ data: [f.p.id, second.id].map(participantId => ({ pollId: polls[1].id, eventId: f.event.id, participantId, optionId: polls[1].options[0].id })) });
  const expected: Snapshot = { ...f.event, participants: [f.p, second].map(p => ({ id: p.id, response: null, invited: true, usableAccess: true })),
    polls: polls.map((p, i) => ({ ...p, options: p.options.map(({ id, label, amountMinor, currency }) => ({ id, label, amountMinor, currency })), ballots: [
      { participantId: f.p.id, optionIds: i === 0 ? p.options.map(o => o.id) : [p.options[0].id] },
      { participantId: second.id, optionIds: i === 0 ? [] : [p.options[0].id] },
    ] })) };
  const result = await get(f.event.id, f.cookie); assert.equal(result.status, 200);
  assert.deepEqual(result.body.insights, evaluateCoordination(expected, new Date(result.body.evaluatedAt)));
  assert.deepEqual(result.body.insights.filter((i: { rule: string }) => i.rule === 'R04').map((i: { pollId: string }) => i.pollId), [polls[0].id]);
});
