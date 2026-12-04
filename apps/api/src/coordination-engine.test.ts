import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateCoordination as evaluate, type Snapshot } from './coordination-engine.js';
const at = new Date('2027-01-01T12:00:00.000Z'); const day = 86400000;
const person = (id: string, response: string | null = null) => ({ id, response, invited: true, usableAccess: true });
const fixture = (): Snapshot => ({ id: 'event', status: 'OPEN', startsAt: null, endsAt: null, participants: [], polls: [] });
const poll = (kind = 'DATE'): Snapshot['polls'][number] => ({ id: 'poll', question: 'Choose', kind, status: 'OPEN',
  createdAt: new Date(at.getTime() - 2 * day), closesAt: null,
  options: ['a', 'b'].map((id, i) => ({ id, label: id, amountMinor: (i + 1) * 1000, currency: 'USD' })), ballots: [] });
const codes = (s: Snapshot) => evaluate(s, at).map(i => i.rule);
test('coordination: zero participants, absent dates and explicit responses are not negative evidence', () => {
  const s = fixture(); assert.deepEqual(evaluate(s, at), []);
  s.participants = [person('yes', 'YES'), person('no', 'NO'), person('maybe', 'MAYBE'), person('missing'), { ...person('uninvited'), invited: false }];
  const result = evaluate(s, at); assert.deepEqual(result.map(i => i.rule), ['R01']);
  assert.deepEqual(result[0].participantIds, ['missing']); assert.match(result[0].reason, /not an overdue/);
});
test('coordination: seven-day UTC boundary elevates without duplicate RSVP warnings', () => {
  const s = fixture(); s.participants = [person('a')];
  for (const [offset, rule] of [[7 * day + 1, 'R01'], [7 * day, 'R03'], [0, 'R03'], [-1, 'R01']] as const) {
    s.startsAt = new Date(at.getTime() + offset); assert.deepEqual(codes(s), [rule]);
  }
});
test('coordination: inaccessible invitation and usable replacement produce exclusive cards', () => {
  const s = fixture(); s.participants = [{ ...person('a'), usableAccess: false }];
  assert.deepEqual(codes(s), ['R02']); s.participants[0].usableAccess = true;
  assert.deepEqual(codes(s), ['R01']);
  s.participants[0].usableAccess = false; s.startsAt = new Date(at.getTime() + day);
  assert.deepEqual(codes(s), ['R02']); assert.equal(evaluate(s, at)[0].severity, 'HIGH');
});
test('coordination: date conflicts require two submitted ballots and respect none available', () => {
  const s = fixture(); s.participants = [person('a', 'YES'), person('b', 'MAYBE'), person('c', 'NO')]; const p = poll(); s.polls = [p];
  p.ballots = [{ participantId: 'a', optionIds: ['a'] }]; assert.ok(!codes(s).includes('R04'));
  p.ballots.push({ participantId: 'b', optionIds: ['a', 'b'] }); assert.deepEqual(codes(s), []);
  p.ballots[1].optionIds = ['b']; assert.deepEqual(codes(s), ['R04']);
  p.ballots[1].optionIds = []; assert.deepEqual(codes(s), ['R04']);
  p.ballots[1].optionIds = ['a']; p.ballots.push({ participantId: 'c', optionIds: [] }); assert.deepEqual(codes(s), []);
});
test('coordination: budget split threshold uses submitted ballots and integer amounts', () => {
  const s = fixture(); const p = poll('BUDGET'); s.polls = [p];
  s.participants = Array.from({ length: 5 }, (_, i) => person(String(i), 'YES'));
  p.ballots = s.participants.map((v, i) => ({ participantId: v.id, optionIds: [i < 3 ? 'a' : 'b'] }));
  assert.deepEqual(codes(s), ['R05']); assert.match(evaluate(s, at)[0].reason, /do not establish affordability/);
  p.ballots[3].optionIds = ['a']; assert.deepEqual(codes(s), []);
  p.ballots[3].optionIds = ['b']; p.options[0].amountMinor = null; assert.deepEqual(codes(s), []);
  p.options[0].amountMinor = 1000; p.options[0].currency = 'GBP'; assert.deepEqual(codes(s), []);
  p.options.forEach(o => { o.currency = 'ZZZ'; }); assert.deepEqual(codes(s), []);
});
test('coordination: positive activity ties only; zero votes are not a tie', () => {
  const s = fixture(); const p = poll('ACTIVITY'); p.createdAt = at; s.polls = [p]; s.participants = [person('a', 'YES'), person('b', 'YES')];
  assert.deepEqual(codes(s), []); p.ballots = [{ participantId: 'a', optionIds: ['a'] }, { participantId: 'b', optionIds: ['b'] }];
  assert.deepEqual(codes(s), ['R06']);
});
test('coordination: 70 percent and 48-hour boundaries count ballots, excluding declined attendees', () => {
  const s = fixture(); s.participants = Array.from({ length: 10 }, (_, i) => person(String(i), 'YES')); s.participants.push(person('declined', 'NO'));
  const p = poll(); s.polls = [p]; p.ballots = s.participants.slice(0, 7).map(v => ({ participantId: v.id, optionIds: ['a', 'b'] }));
  assert.deepEqual(codes(s), []); p.ballots.pop(); assert.deepEqual(codes(s), ['R07']);
  p.createdAt = new Date(at.getTime() - 2 * day + 1); assert.deepEqual(codes(s), []);
});
test('coordination: deadline equality is overdue; closed and cancelled polls are suppressed', () => {
  const s = fixture(); s.participants = [person('a', 'YES')]; const p = poll(); s.polls = [p]; p.closesAt = at;
  assert.deepEqual(codes(s), ['R08']); for (const status of ['CLOSED', 'CANCELLED']) { p.status = status; assert.deepEqual(codes(s), []); }
});
test('coordination: inactive or ended events have no actions; missing end remains unknown', () => {
  const s = fixture(); s.participants = [person('a')];
  for (const status of ['DRAFT', 'FINALIZED', 'CANCELLED']) { s.status = status; assert.deepEqual(codes(s), []); }
  s.status = 'OPEN'; s.endsAt = at; assert.deepEqual(codes(s), []); s.endsAt = null; assert.deepEqual(codes(s), ['R01']);
});
test('coordination: stable identifiers, deterministic ordering and no mutation', () => {
  const s = fixture(); s.participants = [person('z'), person('a')]; s.polls = [poll(), { ...poll(), id: 'other' }];
  const before = structuredClone(s); const first = evaluate(s, at);
  assert.deepEqual(s, before); s.participants.reverse(); s.polls.reverse(); assert.deepEqual(evaluate(s, at), first);
  assert.equal(new Set(first.map(i => i.id)).size, first.length);
  assert.deepEqual(evaluate(s, new Date(at.getTime() + 1)).map(i => i.id), first.map(i => i.id));
});
