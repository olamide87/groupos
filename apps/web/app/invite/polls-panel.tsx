'use client';
import { Badge, Button, Card, Feedback, type FeedbackState } from '../components/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParticipantEditor, type ParticipantBoundary } from './use-participant-editor';
type Option = { id: string; label: string; startsAt: string | null; endsAt: string | null; amountMinor: number | null; currency: string | null };
type Poll = { id: string; question: string; kind: 'DATE' | 'BUDGET' | 'ACTIVITY'; status: string; version: number; closesAt: string | null; canVote: boolean; options: Option[]; ballot: { version: number; optionIds: string[] } };
type Submission = { optionIds: string[]; expectedVersion: number; expectedPollVersion: number; requestId: string };
const kindLabels = { DATE: 'Date availability', BUDGET: 'Budget preference', ACTIVITY: 'Activity preference' };
function VotingForm({ poll: initial, path, offset, onUnavailable, onLock }: { poll: Poll; path: string; offset: number } & ParticipantBoundary) {
  const editor = useParticipantEditor<Poll, Submission>({ id: initial.id, initial, path: `${path}/${initial.id}/vote`, saved: 'Your vote is saved.', onUnavailable, onLock,
    load: async request => { const data = await (await request(`${path}?offset=${offset}`)).json(); const poll = data.polls.find((p: Poll) => p.id === initial.id); if (!poll) throw new Error('Poll no longer on this page'); return poll; } });
  const [selected, setSelected] = useState(initial.ballot.optionIds);
  const [unavailable, setUnavailable] = useState(initial.kind === 'DATE' && initial.ballot.version > 0 && !initial.ballot.optionIds.length);
  const poll = editor.snapshot;
  useEffect(() => { if (poll) { setSelected(poll.ballot.optionIds); setUnavailable(poll.kind === 'DATE' && poll.ballot.version > 0 && !poll.ballot.optionIds.length); } }, [poll]);
  const hasSaved = !!poll && (poll.ballot.version > 0 || poll.ballot.optionIds.length > 0);
  const valid = selected.length > 0 || unavailable;
  const dirty = !!poll && (hasSaved ? JSON.stringify([...selected].sort()) !== JSON.stringify([...poll.ballot.optionIds].sort()) || unavailable !== (poll.kind === 'DATE' && !poll.ballot.optionIds.length) : valid);
  return <Card className="participant-poll" aria-labelledby={`poll-${initial.id}`}>
    <Badge tone="info">{kindLabels[initial.kind]}</Badge><h3 id={`poll-${initial.id}`}>{poll?.question ?? initial.question}</h3>
    {poll && <form onSubmit={event => { event.preventDefault(); if (valid && poll.canVote) void editor.submit(() => ({ optionIds: [...selected], expectedVersion: poll.ballot.version, expectedPollVersion: poll.version, requestId: crypto.randomUUID() })); }}>
      <fieldset disabled={editor.locked || !poll.canVote}>
        <legend>{poll.question}</legend>
        <p>{poll.kind === 'DATE' ? 'Choose every date that works, or explicitly choose none. Times are shown in your local time.' : 'Choose the one option that suits you best.'}</p>
        <p className="saved-state">{hasSaved ? poll.kind === 'DATE' && !poll.ballot.optionIds.length ? 'Saved availability: none of these dates work for you.' : `Saved ${poll.kind === 'DATE' ? 'availability' : 'preference'}: ${poll.options.filter(o => poll.ballot.optionIds.includes(o.id)).map(o => o.label).join(', ')}` : 'You have not voted yet.'}</p>
        {poll.options.map(option => {
          const amount = option.amountMinor !== null && option.currency ? new Intl.NumberFormat(undefined, { style: 'currency', currency: option.currency }).format(option.amountMinor / 100) : null;
          return <label key={option.id} className="choice participant-choice"><input type={poll.kind === 'DATE' ? 'checkbox' : 'radio'} name={poll.id} checked={selected.includes(option.id)} onChange={event => {
            if (!editor.edit()) return; setUnavailable(false); setSelected(poll.kind === 'DATE' ? (event.target.checked ? [...selected, option.id] : selected.filter(id => id !== option.id)) : [option.id]);
          }} /><span className="choice-copy"><span>{option.label}</span>
            {option.startsAt && option.endsAt && <small>{new Date(option.startsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} – {new Date(option.endsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} (your local time)</small>}
            {amount && option.label.trim() !== amount && <small>{amount} ({option.currency})</small>}
          </span></label>;
        })}
        {poll.kind === 'DATE' && <label className="choice participant-choice unavailable-choice"><input type="checkbox" checked={unavailable} onChange={event => { if (!editor.edit()) return; setUnavailable(event.target.checked); if (event.target.checked) setSelected([]); }} />None of these dates work for me</label>}
      </fieldset>
      <p className="selection-state">{dirty ? 'Unsaved changes — save when you are ready.' : valid && hasSaved ? 'These are your saved choices.' : 'Choose an option before saving. Nothing is submitted automatically.'}</p>
      {poll.canVote ? <Button variant="primary" type="submit" disabled={!valid || (editor.locked && !editor.unresolved)}>{editor.unresolved ? 'Retry same vote' : editor.phase === 'saving' ? 'Saving…' : 'Save vote'}</Button> : <p className="restriction">This poll is {poll.status === 'CANCELLED' ? 'cancelled' : 'closed for voting'}. Your saved response is retained.</p>}
      {poll.closesAt && <p className="muted">Closes: {new Date(poll.closesAt).toLocaleString()} (your local time)</p>}
    </form>}
    <Feedback tone={editor.feedback.tone}>{editor.feedback.message}</Feedback>
    {editor.phase === 'refresh-failed' && <Button onClick={() => void editor.refresh()}>Refresh saved vote</Button>}
  </Card>;
}
export default function PollsPanel({ eventId, onUnavailable, onLock }: { eventId: string } & ParticipantBoundary) {
  const [polls, setPolls] = useState<Poll[]>([]); const [offset, setOffset] = useState(0); const [revision, setRevision] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackState>({ message: 'Loading polls…', tone: 'info' }); const [ready, setReady] = useState(false); const [loading, setLoading] = useState(false);
  const [locks, setLocks] = useState<Record<string, boolean>>({}); const busy = useRef(false); const alive = useRef(true); const generation = useRef(0);
  const path = `/api/v1/participant/events/${encodeURIComponent(eventId)}/polls`;
  const locked = Object.values(locks).some(Boolean);
  const lock = useCallback((id: string, value: boolean) => setLocks(current => current[id] === value ? current : { ...current, [id]: value }), []);
  useEffect(() => { onLock('polls', loading || locked); }, [loading, locked, onLock]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current++; busy.current = false; onLock('polls', false); }; }, [onLock]);
  async function load(nextOffset = offset) {
    if (busy.current || locked) return;
    busy.current = true; const ticket = ++generation.current; setLoading(true); setReady(false); setPolls([]); setFeedback({ message: 'Loading polls…', tone: 'info' });
    try {
      const response = await fetch(`${path}?offset=${nextOffset}`, { cache: 'no-store' });
      if (!alive.current || ticket !== generation.current) return;
      if ([401,403,404].includes(response.status)) { onUnavailable(); return; }
      if (!response.ok) throw new Error();
      const data = await response.json(); if (!alive.current || ticket !== generation.current) return;
      setPolls(data.polls); setOffset(nextOffset); setRevision(n => n + 1); setReady(true); setFeedback({ message: '', tone: 'info' });
    } catch { if (alive.current && ticket === generation.current) setFeedback({ message: 'Unable to load polls. Refresh to try again; previous choices are not actionable.', tone: 'error' }); }
    finally { if (alive.current && ticket === generation.current) { busy.current = false; setLoading(false); } }
  }
  useEffect(() => { void load(0); }, [eventId]);
  return <section aria-labelledby="polls-title" className="participant-polls">
    <p className="eyebrow">Make it work for you</p><h2 id="polls-title">Your preferences</h2><p>Each poll saves separately. Your choices help shape the outing.</p>
    <Feedback tone={feedback.tone}>{feedback.message}</Feedback>
    {ready && !polls.length && <Card><p>No polls on this page. Check back when your organizer adds choices.</p></Card>}
    {polls.map(poll => <VotingForm key={`${revision}-${poll.id}`} poll={poll} path={path} offset={offset} onUnavailable={onUnavailable} onLock={lock} />)}
    <div className="actions"><Button disabled={loading || locked} onClick={() => void load()}>Refresh polls</Button>
      {offset > 0 && <Button disabled={loading || locked} onClick={() => void load(offset - 20)}>Previous polls</Button>}
      {ready && polls.length === 20 && <Button disabled={loading || locked} onClick={() => void load(offset + 20)}>More polls</Button>}</div>
    {locked && !loading && <p className="muted">Finish or retry your pending response before refreshing or changing pages.</p>}
  </section>;
}
