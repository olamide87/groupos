// Pure rules: all time comparisons use the caller's evaluation timestamp.
export interface Snapshot {
  id: string; status: string; startsAt: Date | null; endsAt: Date | null;
  participants: { id: string; response: string | null; invited: boolean; usableAccess: boolean }[];
  polls: { id: string; question: string; kind: string; status: string; createdAt: Date; closesAt: Date | null;
    options: { id: string; label: string; amountMinor: number | null; currency: string | null }[];
    ballots: { participantId: string; optionIds: string[] }[] }[];
}
export interface Insight {
  id: string; rule: string; ruleVersion: 1; eventId: string; pollId?: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW'; title: string; reason: string;
  evidence: { affected?: number; eligible?: number; responded?: number; thresholdPercent?: number;
    pollQuestion?: string; deadline?: string; startsAt?: string; options?: { id: string; label: string; count: number; amountMinor: number | null; currency: string | null }[] };
  participantIds: string[]; action: { label: string; section: 'participants' | 'polls' }; evaluatedAt: string;
}
const day = 86400000;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
export function evaluateCoordination(snapshot: Snapshot, at: Date): Insight[] {
  const now = at.getTime();
  if (!Number.isFinite(now)) throw new Error('Valid evaluation timestamp required');
  if (snapshot.status !== 'OPEN' || (snapshot.endsAt && snapshot.endsAt.getTime() <= now)) return [];
  const insights: Insight[] = [];
  const add = (rule: string, severity: Insight['severity'], title: string, reason: string,
    evidence: Insight['evidence'], participants: string[], section: 'participants' | 'polls', label: string, pollId?: string) => {
    insights.push({ id: `${snapshot.id}:${rule}:v1:${pollId ?? 'event'}`, rule, ruleVersion: 1, eventId: snapshot.id,
      ...(pollId ? { pollId } : {}), severity, title, reason, evidence,
      participantIds: [...participants].sort(compare), action: { label, section }, evaluatedAt: at.toISOString() });
  };
  const missing = snapshot.participants.filter(p => p.invited && p.response === null);
  const blocked = missing.filter(p => !p.usableAccess);
  const reachable = missing.filter(p => p.usableAccess);
  const start = snapshot.startsAt?.getTime();
  const urgent = start !== undefined && start >= now && start <= now + 7 * day;
  if (blocked.length) add('R02', urgent ? 'HIGH' : 'MEDIUM', 'Invitation attention required',
    `Invited participants without an RSVP or usable access: ${blocked.length}.${urgent ? ' The event starts within seven days.' : ''}`,
    { affected: blocked.length }, blocked.map(p => p.id), 'participants', 'Review invitations');
  if (reachable.length) {
    add(urgent ? 'R03' : 'R01', urgent ? 'HIGH' : 'LOW', urgent ? 'Confirm attendance soon' : 'Awaiting RSVPs',
      `Invited participants awaiting an RSVP: ${reachable.length}.${urgent ? ' The event starts within seven days.' : ' This is not an overdue judgment.'}`,
      { affected: reachable.length, ...(snapshot.startsAt ? { startsAt: snapshot.startsAt.toISOString() } : {}) },
      reachable.map(p => p.id), 'participants', 'Review participants and responses');
  }
  const eligible = new Set(snapshot.participants.filter(p => p.invited && p.response !== 'NO').map(p => p.id));
  for (const poll of snapshot.polls) {
    if (poll.status !== 'OPEN') continue;
    const ballots = poll.ballots.filter(b => eligible.has(b.participantId));
    const context = { pollQuestion: poll.question, eligible: eligible.size, responded: ballots.length };
    if (poll.closesAt && poll.closesAt.getTime() <= now) {
      add('R08', 'MEDIUM', 'Poll deadline passed', 'The deadline has passed but the poll remains OPEN. Review its results and close or cancel it explicitly.',
        { ...context, deadline: poll.closesAt.toISOString() }, [], 'polls', 'Review overdue poll', poll.id);
      continue; // No simultaneous request for more votes when voting is no longer allowed.
    }
    if (eligible.size && now - poll.createdAt.getTime() >= 2 * day && ballots.length * 100 < eligible.size * 70)
      add('R07', 'MEDIUM', 'Low poll participation', `${ballots.length} of ${eligible.size} eligible participants submitted a ballot after the 48-hour grace period.`,
        { ...context, thresholdPercent: 70 }, [...eligible].filter(id => !ballots.some(b => b.participantId === id)), 'polls', 'Review outstanding ballots', poll.id);
    if (ballots.length < 2 || poll.options.length < 2) continue;
    const counts = poll.options.map(o => ({ ...o, count: ballots.filter(b => b.optionIds.includes(o.id)).length }))
      .sort((a, b) => b.count - a.count || compare(a.id, b.id));
    if (poll.kind === 'DATE' && !counts.some(o => o.count === ballots.length))
      add('R04', 'MEDIUM', 'No common date availability', 'No option is selected by every eligible respondent. Missing ballots are not treated as unavailable; empty submitted ballots are.',
        { ...context, options: counts }, ballots.map(b => b.participantId), 'polls', 'Review date options', poll.id);
    if (poll.kind === 'BUDGET' && counts.every(o => Number.isInteger(o.amountMinor) && o.amountMinor! >= 0 && o.amountMinor! <= 100000000
        && ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'NGN'].includes(o.currency ?? ''))
        && new Set(counts.map(o => o.currency)).size === 1 && counts[1].count > 0
        && (counts[0].count - counts[1].count) * 100 <= ballots.length * 20)
      add('R05', 'MEDIUM', 'Split budget preferences', 'The two leading options differ by at most 20 percentage points of submitted ballots. Preferences do not establish affordability.',
        { ...context, options: counts }, [], 'polls', 'Review budget preferences', poll.id);
    if (poll.kind === 'ACTIVITY' && counts[0].count > 0 && counts[0].count === counts[1].count)
      add('R06', 'MEDIUM', 'Tied activity preferences', 'At least two leading activity options have the same positive vote count.',
        { ...context, options: counts }, [], 'polls', 'Review activity preferences', poll.id);
  }
  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return insights.sort((a, b) => rank[a.severity] - rank[b.severity] || compare(a.id, b.id));
}
