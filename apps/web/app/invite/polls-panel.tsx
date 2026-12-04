'use client';
import { Button, Card, Feedback, type FeedbackState } from '../components/ui';

import { useEffect, useRef, useState } from 'react';
type Option = { id: string; label: string; startsAt: string | null; endsAt: string | null; amountMinor: number | null; currency: string | null };
type Poll = { id: string; question: string; kind: 'DATE' | 'BUDGET' | 'ACTIVITY'; status: string; version: number; closesAt: string | null; canVote: boolean; options: Option[]; ballot: { version: number; optionIds: string[] } };
type Submission = { optionIds: string[]; expectedVersion: number; expectedPollVersion: number; requestId: string };

function VotingForm({ poll, path, refresh }: { poll: Poll; path: string; refresh: () => Promise<void> }) {
  const [selected, setSelected] = useState(poll.ballot.optionIds);
  const [busy, setBusy] = useState(false); const [feedback, setFeedback] = useState<FeedbackState>({ message: '', tone: 'info' });
  const pending = useRef<Submission | null>(null);
  useEffect(() => { setSelected(poll.ballot.optionIds); pending.current = null; }, [poll.ballot.version, poll.version]);
  async function save() {
    if (busy || (poll.kind !== 'DATE' && !selected.length)) return;
    setBusy(true); setFeedback({ message: '', tone: 'info' });
    try {
      pending.current ??= { optionIds: selected, expectedVersion: poll.ballot.version, expectedPollVersion: poll.version, requestId: crypto.randomUUID() };
      const response = await fetch(`${path}/${poll.id}/vote`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GroupOS-Request': '1' }, body: JSON.stringify(pending.current) });
      if (response.status === 409) { pending.current = null; await refresh(); setFeedback({ message: 'The poll or your vote changed. Review before submitting again.', tone: 'warning' }); return; }
      if (!response.ok) throw new Error('Unable to vote. Access may have expired or the poll may be unavailable.');
      pending.current = null; await refresh(); setFeedback({ message: 'Your vote is saved.', tone: 'success' });
    } catch (error) { setFeedback({ message: error instanceof Error ? error.message : 'Unable to save. Retry to confirm.', tone: 'error' }); }
    finally { setBusy(false); }
  }
  return <form onSubmit={event => { event.preventDefault(); save(); }}>
    <fieldset disabled={busy || !poll.canVote}>
      <legend>{poll.question}</legend>
      <p>{poll.kind === 'DATE' ? 'Select every time you are available, or leave all unchecked if none work.' : 'Select one preference.'}</p>
      <p>{poll.ballot.version > 0 || poll.ballot.optionIds.length ? 'Your saved choices are shown below.' : 'You have not voted yet.'}</p>
      {poll.options.map(option => <label key={option.id} className="choice">
        <input type={poll.kind === 'DATE' ? 'checkbox' : 'radio'} name={poll.id} checked={selected.includes(option.id)} onChange={event => {
          pending.current = null;
          setSelected(poll.kind === 'DATE' ? (event.target.checked ? [...selected, option.id] : selected.filter(id => id !== option.id)) : [option.id]);
        }} /> {option.label}
        {option.startsAt && option.endsAt && <span> — {new Date(option.startsAt).toLocaleString()} to {new Date(option.endsAt).toLocaleString()} (your local time)</span>}
        {option.amountMinor !== null && option.currency && <span> — {new Intl.NumberFormat(undefined, { style: 'currency', currency: option.currency }).format(option.amountMinor / 100)}</span>}
      </label>)}
      {poll.canVote && <Button variant="primary" type="submit" disabled={(poll.kind !== 'DATE' && !selected.length) || busy}>{busy ? 'Saving…' : 'Save vote'}</Button>}
    </fieldset>
    {!poll.canVote && <p>This poll is {poll.status === 'CANCELLED' ? 'cancelled' : 'closed for voting'}.</p>}
    {poll.closesAt && <p>Closes: {new Date(poll.closesAt).toLocaleString()}</p>}
    <Feedback tone={feedback.tone}>{feedback.message}</Feedback>
  </form>;
}

export default function PollsPanel({ eventId }: { eventId: string }) {
  const [polls, setPolls] = useState<Poll[]>([]); const [offset, setOffset] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackState>({ message: 'Loading polls…', tone: 'info' }); const [ready, setReady] = useState(false);
  const path = `/api/v1/participant/events/${encodeURIComponent(eventId)}/polls`;
  async function load() {
    const response = await fetch(`${path}?offset=${offset}`, { cache: 'no-store' });
    if (!response.ok) { setPolls([]); setReady(false); throw new Error('Unable to load polls. Ask the organizer for a new invitation if your access expired.'); }
    setPolls((await response.json()).polls); setReady(true); setFeedback({ message: '', tone: 'info' });
  }
  useEffect(() => { load().catch(error => setFeedback({ message: error.message, tone: 'error' })); }, [eventId, offset]);
  return <Card aria-labelledby="polls-title">
    <h2 id="polls-title">Your preferences</h2>
    {ready && !polls.length && <p>No polls on this page.</p>}
    {polls.map(poll => <VotingForm key={poll.id} poll={poll} path={path} refresh={load} />)}
    <Feedback tone={feedback.tone}>{feedback.message}</Feedback>
    <Button type="button" onClick={() => load().catch(error => setFeedback({ message: error.message, tone: 'error' }))}>Refresh polls</Button>{' '}
    {offset > 0 && <Button type="button" onClick={() => setOffset(offset - 20)}>Previous polls</Button>}{' '}
    {polls.length === 20 && <Button type="button" onClick={() => setOffset(offset + 20)}>More polls</Button>}
  </Card>;
}
