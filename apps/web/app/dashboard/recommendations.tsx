'use client';
import { useEffect, useRef, useState } from 'react';
import { record, recommendationRow, uuid } from './receipts';
import { Feedback } from '../components/ui';
import { api, getActiveMutations, messageOf } from './api';
type Recommendation = { id: string; source: 'RULE' | 'AI'; summary: string; rationale: string; messageDraft: string | null; status: string; version: number; provider: string | null; model: string | null; stale: boolean; evidence: { id: string; rule: string; reason: string; severity: string }[] | null };
type Result = { recommendations: Recommendation[]; provider: string; limit: number; nextCursor: string | null };
const statuses: Record<string,string> = { PENDING:'Awaiting your review', APPROVED:'Approved', DISMISSED:'Dismissed' };
function validResult(v: unknown, eventId: string, cursor: string | null): v is Result {
  return record(v) && typeof v.provider === 'string' && v.provider.length > 0 && v.limit === 100
    && Array.isArray(v.recommendations) && v.recommendations.length <= 100
    && new Set(v.recommendations.map(r => record(r) ? r.id : null)).size === v.recommendations.length
    && (v.nextCursor === null || (uuid(v.nextCursor) && v.nextCursor !== cursor && v.recommendations.length === 100 && record(v.recommendations[99]) && v.recommendations[99].id === v.nextCursor))
    && v.recommendations.every(r => recommendationRow(r,eventId) && typeof r.stale === 'boolean'
      && (r.provider === null || typeof r.provider === 'string') && (r.model === null || typeof r.model === 'string')
      && (r.messageDraft === null || typeof r.messageDraft === 'string')
      && (r.evidence === null || (Array.isArray(r.evidence) && r.evidence.every((e: unknown) => record(e)
        && typeof e.id === 'string' && typeof e.rule === 'string' && typeof e.reason === 'string' && ['HIGH','MEDIUM','LOW'].includes(String(e.severity))))));
}
export default function Recommendations({ eventId, revision }: { eventId: string; revision: number }) {
  const [received, setData] = useState<{key:string; value:Result} | null>(null);
  const scope = `${eventId}:${revision}`;
  const data = received?.key === scope ? received.value : null; const [error, setError] = useState(''); const [busy, setBusy] = useState(true);
  const submitting = useRef(false);
  const [page, setPage] = useState<{scope:string; cursor:string | null} | null>(null);
  const cursor = page?.scope === scope ? page.cursor : null;
  const setCursor = (value: string | null) => setPage({scope,cursor:value});
  const [refresh, setRefresh] = useState(0); const request = useRef(0);
  useEffect(() => {
    const id = ++request.current; setData(null); setError(''); setBusy(true);
    api<Result>(`/events/${eventId}/recommendations${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`).then(v => { if (!validResult(v,eventId,cursor)) throw new Error('Invalid recommendation response. Refresh to try again.'); if (id === request.current) setData({key:scope,value:v}); })
      .catch(e => { if (id === request.current) setError(messageOf(e)); }).finally(() => { if (id === request.current) setBusy(false); });
    return () => { request.current++; };
  }, [eventId, revision, refresh, cursor]);
  async function mutate(path: string, body: object) {
    if (submitting.current || getActiveMutations()) return; submitting.current = true; const id = ++request.current; setBusy(true); setError(''); setData(null);
    try { await api(`/events/${eventId}/recommendations/${path}`, 'POST', body); if (id === request.current) { setCursor(null); setRefresh(v => v + 1); } }
    catch(e) { if (id === request.current) { setError(messageOf(e)); setBusy(false); } } finally { submitting.current = false; }
  }
  return <section className="panel recommendation-workspace" aria-label="AI Recommendations">
    <h3>AI Recommendations</h3><p>Suggestions require organizer review. Approval records your decision only: it does not send messages or execute actions.</p>
    <div className="actions"><button type="button" disabled={busy || !data || ['disabled', 'unavailable'].includes(data.provider)} onClick={() => mutate('generate', {})}>Generate recommendations</button>
      <button type="button" disabled={busy} onClick={() => { setData(null); setBusy(true); setRefresh(v => v + 1); }}>Refresh recommendations</button></div>
    {busy && <p role="status">Loading recommendations…</p>}<Feedback tone="error">{error ? `${error} Previous recommendations have been cleared. Refresh before retrying.` : ''}</Feedback>
    {!data && cursor && <button type="button" disabled={busy} onClick={() => { setData(null); setBusy(true); setCursor(null); }}>Newest recommendations</button>}
    {data && <><p>Provider: {data.provider === 'local-test' ? 'Local deterministic test provider — not live AI' : data.provider}</p>
      {['disabled', 'unavailable'].includes(data.provider) && <p>Generation is unavailable. Existing decisions remain available for review.</p>}
      {!data.recommendations.length && <p>No saved recommendations. Generation occurs only when you request it.</p>}
      {data.recommendations.length === data.limit && <p>Showing up to {data.limit} recommendations on this page.</p>}
      {data.recommendations.map(r => <article className="panel ac-recommendation" aria-label={r.summary} key={r.id}><h4>{r.summary}</h4><span className="badge" data-status={r.status}>{statuses[r.status]}</span>
        <p><span>{r.source === 'RULE' ? 'Deterministic rule recommendation' : r.provider === 'local-test' ? 'Local deterministic test output — not live AI' : r.provider ? `AI output: ${r.provider}` : 'Legacy AI recommendation - provider unknown'}</span>{r.model && <> · {r.model}</>}</p>
        <p><strong>Suggested next step: </strong>{r.rationale}</p>
        <details className="ac-evidence"><summary>Review supporting evidence and provenance</summary>
          <p>Provider: {r.provider ?? 'Not recorded'} / Model: {r.model ?? 'Not recorded'}</p>
          {r.evidence?.length ? r.evidence.map(e => <p key={e.id}>{e.severity} / {e.rule}: {e.reason}</p>) : <p>No verifiable supporting evidence is available.</p>}
        </details>
        {r.messageDraft && <><h5>Suggested message preview (not sent)</h5><p className="preserve-lines message-preview">{r.messageDraft}</p></>}
        {r.stale && <p className="stale-evidence">Supporting evidence changed or is unavailable. Refresh coordination and generate again before approval.</p>}
        {r.status === 'PENDING' && <div className="actions"><button type="button" disabled={busy || r.stale} onClick={() => mutate(`${r.id}/approve`, { version: r.version })}>Approve recommendation</button><button type="button" disabled={busy} onClick={() => mutate(`${r.id}/dismiss`, { version: r.version })}>Dismiss recommendation</button></div>}
      </article>)}
      <nav aria-label="Recommendation history">
        {cursor && <button type="button" disabled={busy} onClick={() => { setData(null); setBusy(true); setCursor(null); }}>Newest recommendations</button>}
        {data.nextCursor && <button type="button" disabled={busy} onClick={() => { setData(null); setBusy(true); setCursor(data.nextCursor); }}>Older recommendations</button>}
      </nav></>}
  </section>;
}
