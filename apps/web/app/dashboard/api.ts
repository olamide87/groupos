import { record, uuid, eventRow, invitationRow, pollRow, recommendationRow, receiptValid, emptyReceiptAllowed } from './receipts';
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
// Epoch reset may overlap old completions: only the owning token can release a slot.
const activeMutations = new Set<symbol>();
type Recovery = { path: string; message: string; participantId?: string; eventId?: string };
let recovery: Recovery | null = null;
let sessionEpoch = 0;
let operationVersion = 0;
const drafts = new Set<symbol>();
const mutationListeners = new Set<() => void>();
export function getActiveMutations() { return activeMutations.size + drafts.size + (recovery ? 1 : 0); }
export const getRecovery = () => recovery;
export const getOperationVersion = () => operationVersion;
export function setDraft(id: symbol, dirty: boolean) { if (dirty) drafts.add(id); else drafts.delete(id); notifyMutations(); }
export function clearOperations() { sessionEpoch++; activeMutations.clear(); drafts.clear(); recovery = null; notifyMutations(); }
export function subscribeMutations(listener: () => void) { mutationListeners.add(listener); return () => { mutationListeners.delete(listener); }; }
function notifyMutations() { operationVersion++; mutationListeners.forEach(listener => listener()); }
const obsolete = () => new ApiError(401, 'The session changed while this request was running.');
const invalidReview = () => new Error('Authoritative review is incomplete or invalid. The update remains locked; do not repeat it.');

export async function reconcileOperation() {
  if (!recovery || activeMutations.size) return false;
  const pending = recovery; const epoch = sessionEpoch;
  const read = async (path: string) => { const data = await api<unknown>(path); if (!record(data)) throw invalidReview(); return data; };
  const p = pending.path.split('/').filter(Boolean); const eventId = p[1] ?? pending.eventId;
  if (p[0] === 'auth') {
    const data = await read('/auth/me'); if (!record(data.user) || !uuid(data.user.id)) throw invalidReview();
  } else if (p.length <= 2 || p[2] === 'cancel') {
    if (eventId) { const data = await read(`/events/${eventId}`); if (!eventRow(data.event, eventId)) throw invalidReview(); }
    else {
      // Creation without a trustworthy Location has no id to look up. Review the
      // bounded collection, never assume that the first page contains the result.
      for (let offset = 0; ; offset += 20) {
        if (offset >= 200) throw invalidReview();
        const data = await read(`/events?limit=20&offset=${offset}`);
        if (data.limit !== 20 || data.offset !== offset || !Array.isArray(data.events) || data.events.length > 20 || !data.events.every(e => eventRow(e))) throw invalidReview();
        if (data.events.length < 20) break;
      }
    }
  } else if (p[2] === 'invitations') {
    const data = await read(`/events/${eventId}/invitations`);
    if (!Array.isArray(data.invitations) || data.invitations.length > 100 || !data.invitations.every(invitationRow) || new Set(data.invitations.map(i => i.id)).size !== data.invitations.length) throw invalidReview();
    const id = p[3];
    if (id ? !data.invitations.some(i => record(i) && i.id === id)
      : pending.participantId ? !data.invitations.some(i => record(i) && i.participantId === pending.participantId)
      : data.invitations.length === 100) throw invalidReview();
  } else if (p[2] === 'polls') {
    if (p[3]) {
      const data = await read(`/events/${eventId}/polls/${p[3]}/results`);
      if (!pollRow(data.poll, eventId, p[3]) || !Array.isArray(data.counts) || ![data.total,data.responded,data.pending].every(n => Number.isSafeInteger(n) && Number(n) >= 0)
        || Number(data.responded) + Number(data.pending) !== data.total || !data.counts.every(c => record(c) && uuid(c.optionId) && Number.isSafeInteger(c.count) && Number(c.count) >= 0)) throw invalidReview();
    } else {
      for (let offset = 0; ; offset += 20) {
        if (offset >= 60) throw invalidReview(); // API permits at most 50 polls.
        const data = await read(`/events/${eventId}/polls?offset=${offset}`);
        if (data.offset !== offset || data.limit !== 20 || !Array.isArray(data.polls) || data.polls.length > 20 || !data.polls.every(v => pollRow(v, eventId))) throw invalidReview();
        if (data.polls.length < 20) break;
      }
    }
  } else if (p[2] === 'recommendations') {
    let cursor: string | null = null; const cursors = new Set<string>(); const target = uuid(p[3]) ? p[3] : null;
    for (let page = 0; ; page++) {
      if (page >= 10) throw invalidReview();
      const data = await read(`/events/${eventId}/recommendations${cursor ? `?cursor=${cursor}` : ''}`);
      if (data.limit !== 100 || typeof data.provider !== 'string' || !Array.isArray(data.recommendations) || data.recommendations.length > 100 || !data.recommendations.every(r => recommendationRow(r, eventId) && record(r) && typeof r.stale === 'boolean')
        || new Set(data.recommendations.map(r => r.id)).size !== data.recommendations.length || !(data.nextCursor === null || (uuid(data.nextCursor) && data.recommendations.length === 100 && data.recommendations[99].id === data.nextCursor))) throw invalidReview();
      if (target && data.recommendations.some(r => record(r) && r.id === target)) break;
      if (data.nextCursor === null) { if (target) throw invalidReview(); break; }
      cursor = data.nextCursor as string; if (cursors.has(cursor)) throw invalidReview(); cursors.add(cursor);
    }
  } else throw invalidReview();
  // These reads are observations, not a fence against a delayed server commit.
  if (recovery !== pending || epoch !== sessionEpoch) return false;
  recovery = null; drafts.clear(); notifyMutations(); return true;
}

export async function api<T>(path: string, method = 'GET', body?: unknown, draftOwner?: symbol): Promise<T> {
  const mutation = !['GET','HEAD','OPTIONS'].includes(method.toUpperCase());
  const operation = Symbol('operation'); const epoch = sessionEpoch;
  let createdEventId: string | undefined;
  let successfulStatus: number | undefined;
  // Local rejections happen before the recovery catch: no request was sent.
  if (mutation) {
    if (activeMutations.size || recovery) throw new ApiError(409, 'Finish the current operation or reconcile its outcome before another update.');
    if ([...drafts].some(id => id !== draftOwner)) throw new ApiError(409, 'Finish or discard the other form before saving this update.');
    activeMutations.add(operation); notifyMutations();
  }
  try {
    const response = await fetch(`/api/v1${path}`, {method, cache:'no-store', credentials:'same-origin',
      ...(body === undefined ? {} : {headers:{'Content-Type':'application/json','X-GroupOS-Request':'1'},body:JSON.stringify(body)})});
    if (epoch !== sessionEpoch) throw obsolete();
    if (response.ok) successfulStatus = response.status;
    if (response.status === 401) { clearOperations(); window.dispatchEvent(new Event('groupos-session-expired')); throw new ApiError(401,'Your session expired. Sign in again to continue.'); }
    if (mutation && path === '/events' && response.ok) {
      const location = response.headers.get('location'); const match = location?.match(/^\/api\/v1\/events\/([^/?#]+)$/);
      if (match && uuid(match[1])) createdEventId = match[1];
    }
    const raw = response.status === 204 ? '' : await response.text();
    if (epoch !== sessionEpoch) throw obsolete();
    let data: unknown;
    if (!raw && response.ok && emptyReceiptAllowed(path)) data = undefined;
    else {
      try { data = JSON.parse(raw); } catch { throw new ApiError(response.status, response.ok && mutation ? 'The server accepted the update but its receipt could not be read.' : 'The server response could not be read.'); }
    }
    if (!response.ok) throw new ApiError(response.status, record(data) && typeof data.error === 'string' ? data.error : 'Unable to complete this request. Try refreshing.');
    if (createdEventId && (!record(data) || !record(data.event) || data.event.id !== createdEventId)) throw new ApiError(response.status,'The server accepted the update but returned an inconsistent event identity.');
    if (mutation && !(data === undefined && emptyReceiptAllowed(path)) && !receiptValid(path,data,body,window.location.origin)) throw new ApiError(response.status,'The server accepted the update but returned an invalid receipt.');
    if (path === '/auth/logout' && mutation) clearOperations();
    return data as T;
  } catch (error) {
    // A body transport/validation failure cannot undo known HTTP acceptance.
    if (mutation && successfulStatus !== undefined && !(error instanceof ApiError)) error = new ApiError(successfulStatus, 'The server accepted the update but its receipt could not be read.');
    if (mutation && epoch === sessionEpoch && (!(error instanceof ApiError) || error.status >= 500 || error.status === 409 || error.status < 400)) {
      recovery = {path, eventId:createdEventId, participantId:record(body) && uuid(body.participantId) ? body.participantId : undefined,
        message: error instanceof ApiError && error.status === 409 ? 'The server rejected a conflicting update. Review current server state before another change.'
        : error instanceof ApiError && error.status < 400 ? 'The server confirmed success, but the receipt could not be read. Do not repeat the update; review current server state.'
        : 'The update outcome is uncertain. It may already have succeeded. Do not repeat it; reconcile current server state first.'};
      window.dispatchEvent(new Event('groupos-operation-uncertain'));
    }
    throw error;
  } finally { if (activeMutations.delete(operation)) notifyMutations(); }
}
export const messageOf = (error: unknown) => error instanceof TypeError ? 'Unable to reach GroupOS. Check your connection and refresh.' : error instanceof Error ? error.message : 'Unable to reach GroupOS. Please try again.';
export type Outing = { id: string; title: string; description: string | null; location: string | null; startsAt: string | null; endsAt: string | null; timeZone: string; status: 'DRAFT' | 'OPEN' | 'FINALIZED' | 'CANCELLED' };
export type Counts = { total: number; YES: number; NO: number; MAYBE: number; pending: number };
export const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString() : 'Not set';
