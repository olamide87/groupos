// Small runtime checks for organizer receipts and recovery reads. Extra server fields
// are allowed; required fields and resource identities are never TypeScript-only.
export const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
const nullableText = (v: unknown) => v === null || typeof v === 'string';
const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) && Number.isFinite(Date.parse(v));
const nullableDate = (v: unknown) => v === null || date(v);
const integer = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
export function eventRow(v: unknown, id?: string): boolean {
  if (!record(v) || !uuid(v.id) || (id && v.id !== id) || !text(v.title) || !nullableText(v.description) || !nullableText(v.location)
    || !nullableDate(v.startsAt) || !nullableDate(v.endsAt) || !['DRAFT','OPEN','FINALIZED','CANCELLED'].includes(String(v.status)) || !text(v.timeZone)) return false;
  try { new Intl.DateTimeFormat('en', {timeZone: v.timeZone as string}); return true; } catch { return false; }
}
export function invitationRow(v: unknown): boolean {
  return record(v) && uuid(v.id) && uuid(v.participantId) && date(v.expiresAt) && nullableDate(v.revokedAt) && nullableDate(v.acceptedAt) && date(v.createdAt);
}
export function pollRow(v: unknown, eventId: string, id?: string): boolean {
  return record(v) && uuid(v.id) && (!id || v.id === id) && v.eventId === eventId && text(v.question) && integer(v.version)
    && ['DATE','BUDGET','ACTIVITY'].includes(String(v.kind)) && ['OPEN','CLOSED','CANCELLED'].includes(String(v.status)) && nullableDate(v.closesAt)
    && Array.isArray(v.options) && v.options.length >= 2 && v.options.length <= 20 && v.options.every(o => record(o) && uuid(o.id) && o.pollId === v.id && text(o.label)
      && (v.kind !== 'DATE' || (date(o.startsAt) && date(o.endsAt))) && (v.kind !== 'BUDGET' || (integer(o.amountMinor) && ['USD','GBP','EUR','CAD','AUD','NGN'].includes(String(o.currency)))))
    && new Set(v.options.map(o => o.id)).size === v.options.length;
}
export function recommendationRow(v: unknown, eventId: string, id?: string): boolean {
  return record(v) && uuid(v.id) && (!id || v.id === id) && v.eventId === eventId && integer(v.version) && text(v.summary) && text(v.rationale)
    && ['RULE','AI'].includes(String(v.source)) && ['PENDING','APPROVED','DISMISSED'].includes(String(v.status));
}
export function receiptValid(path: string, data: unknown, body: unknown, origin: string): boolean {
  const p = path.split('/').filter(Boolean);
  if (p[0] !== 'events') return true;
  if (!record(data)) return false;
  if (p.length <= 2 || p[2] === 'cancel') return eventRow(data.event, p[1]);
  if (p[2] === 'invitations' && p.length === 3) {
    if (!invitationRow(data.invitation) || !record(data.invitation) || data.invitation.revokedAt !== null || data.invitation.acceptedAt !== null
      || (record(body) && body.participantId !== undefined && body.participantId !== data.invitation.participantId) || typeof data.invitationUrl !== 'string') return false;
    try {
      const url = new URL(data.invitationUrl); const fragment = new URLSearchParams(url.hash.slice(1));
      return url.origin === origin && !url.username && !url.password && url.pathname === '/invite' && !url.search
        && [...fragment.keys()].length === 2 && fragment.get('event') === p[1] && /^[0-9a-f]{64}$/.test(fragment.get('token') ?? '');
    } catch { return false; }
  }
  if (p[2] === 'polls') return pollRow(data.poll, p[1], p[3]);
  if (p[2] === 'recommendations') return p[3] === 'generate'
    ? Array.isArray(data.recommendations) && data.recommendations.length <= 8 && data.recommendations.every(r => recommendationRow(r, p[1]))
    : recommendationRow(data.recommendation, p[1], p[3]);
  return true;
}
export function emptyReceiptAllowed(path: string) {
  return path === '/auth/logout' || /^\/events\/[^/]+\/invitations\/[^/]+\/revoke$/.test(path);
}
