'use client';
import { useEffect, useState } from 'react';
import { Feedback } from '../components/ui';
import { api, messageOf } from './api';
type Insight = { id: string; rule: string; severity: string; title: string; reason: string; pollId?: string;
  evidence: { pollQuestion?: string; affected?: number; responded?: number; eligible?: number };
  action: { label: string; section: 'participants' | 'polls' } };
type Evaluation = { evaluatedAt: string; insights: Insight[] };
export default function Coordination({ eventId, revision, select }: { eventId: string; revision: number; select: (section: string) => void }) {
  const [data, setData] = useState<Evaluation | null>(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true; setData(null); setError(''); setLoading(true);
    api<Evaluation>(`/events/${eventId}/coordination`).then(result => { if (active) setData(result); })
      .catch(e => { if (active) setError(messageOf(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [eventId, revision, refresh]);
  return <section className="panel coordination-workspace" aria-label="Coordination Action Center">
    <div className="heading"><div><h3>Coordination insights</h3><p>Deterministic suggestions for organizer review. No messages or changes are sent automatically.</p></div>
      <button disabled={loading} onClick={() => { setData(null); setRefresh(v => v + 1); }}>Refresh coordination</button></div>
    {loading && <p role="status">Evaluating coordination…</p>}
    <Feedback tone="error">{error ? `Unable to evaluate coordination: ${error} Previous suggestions have been cleared.` : ''}</Feedback>
    {!loading && data && <><p role="status">{data.insights.length} active coordination issue{data.insights.length === 1 ? '' : 's'}</p>
      <p className="muted">Last successful evaluation: <time dateTime={data.evaluatedAt}>{data.evaluatedAt} (UTC)</time></p>
      {!data.insights.length && <p>No actionable issues found under the current rules.</p>}
      {data.insights.map(insight => <article className="panel" key={insight.id} aria-label={insight.title}>
        <span className="badge">{insight.severity} · {insight.rule}</span><h4>{insight.title}</h4>
        {insight.evidence.pollQuestion && <p>Poll: {insight.evidence.pollQuestion}</p>}<p>{insight.reason}</p>
        {insight.evidence.eligible !== undefined && <p>{insight.evidence.responded} of {insight.evidence.eligible} eligible participants responded.</p>}
        <button onClick={() => { select(insight.action.section); }}>{insight.action.label}</button>
      </article>)}</>}
  </section>;
}
