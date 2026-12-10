'use client';
import { useEffect, useRef, useState } from 'react';
import { Feedback } from '../components/ui';
import { api, getActiveMutations, messageOf } from './api';
type Recommendation = { id: string; source: 'RULE' | 'AI'; summary: string; rationale: string; messageDraft: string | null; status: string; version: number; provider: string | null; model: string | null; stale: boolean; evidence: { id: string; rule: string; reason: string; severity: string }[] | null };
type Result = { recommendations: Recommendation[]; provider: string; limit: number; nextCursor: string | null };
export default function Recommendations({ eventId, revision }: { eventId: string; revision: number }) {
  const [data, setData] = useState<Result | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(true);
  const submitting = useRef(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0); const request = useRef(0);
  useEffect(() => {
    const id = ++request.current; setData(null); setError(''); setBusy(true);
    api<Result>(`/events/${eventId}/recommendations${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`).then(v => { if (id === request.current) setData(v); })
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
    <div className="actions"><button disabled={busy || !data || ['disabled', 'unavailable'].includes(data.provider)} onClick={() => mutate('generate', {})}>Generate recommendations</button>
      <button disabled={busy} onClick={() => setRefresh(v => v + 1)}>Refresh recommendations</button></div>
    {busy && <p role="status">Loading recommendations…</p>}<Feedback tone="error">{error ? `${error} Previous recommendations have been cleared. Refresh before retrying.` : ''}</Feedback>
    {data && <><p>Provider: {data.provider === 'local-test' ? 'Local deterministic test provider — not live AI' : data.provider}</p>
      {['disabled', 'unavailable'].includes(data.provider) && <p>Generation is unavailable. Existing decisions remain available for review.</p>}
      {!data.recommendations.length && <p>No saved recommendations. Generation occurs only when you request it.</p>}
      {data.recommendations.length === data.limit && <p>Showing up to {data.limit} recommendations on this page.</p>}
      {data.recommendations.map(r => <article className="panel" key={r.id}><h4>{r.summary}</h4><span className="badge">{r.status}</span>
        <p><span>{r.source === 'RULE' ? 'Deterministic rule recommendation' : r.provider === 'local-test' ? 'Local deterministic test output — not live AI' : r.provider ? `AI output: ${r.provider}` : 'Legacy AI recommendation - provider unknown'}</span>{r.model && <> · {r.model}</>}</p>
        <p>{r.rationale}</p>{r.evidence?.map(e => <p key={e.id}>{e.severity} · {e.rule}: {e.reason}</p>)}
        {r.messageDraft && <><h4>Suggested message preview (not sent)</h4><p className="preserve-lines message-preview">{r.messageDraft}</p></>}
        {r.stale && <p className="stale-evidence">Supporting evidence changed or is unavailable. Refresh coordination and generate again before approval.</p>}
        {r.status === 'PENDING' && <div className="actions"><button disabled={busy || r.stale} onClick={() => mutate(`${r.id}/approve`, { version: r.version })}>Approve recommendation</button><button disabled={busy} onClick={() => mutate(`${r.id}/dismiss`, { version: r.version })}>Dismiss recommendation</button></div>}
      </article>)}
      <nav aria-label="Recommendation history">
        {cursor && <button disabled={busy} onClick={() => { setData(null); setCursor(null); }}>Newest recommendations</button>}
        {data.nextCursor && <button disabled={busy} onClick={() => { setData(null); setCursor(data.nextCursor); }}>Older recommendations</button>}
      </nav></>}
  </section>;
}
