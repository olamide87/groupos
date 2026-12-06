'use client';
import { Button, Card, Feedback } from '../components/ui';
import { useEffect, useState } from 'react';
import { useParticipantEditor, type ParticipantBoundary } from './use-participant-editor';
type Choice = 'YES' | 'NO' | 'MAYBE';
type Current = { response: Choice | null; version: number; updatedAt: string | null };
type Submission = { response: Choice; expectedVersion: number; requestId: string };
type History = { id: string; response: Choice; revision: number | null; recordedAt: string };
type State = { rsvp: Current; canRespond: boolean; history: History[] };
const labels: Record<Choice, string> = { YES: 'Count me in', MAYBE: 'Maybe', NO: "Can't make it" };
export default function RsvpPanel({ eventId, onUnavailable, onLock }: { eventId: string } & ParticipantBoundary) {
  const path = `/api/v1/participant/events/${encodeURIComponent(eventId)}/rsvp`;
  const editor = useParticipantEditor<State, Submission>({ id: 'rsvp', initial: null, path, saved: 'Your response is saved.', onUnavailable, onLock,
    load: async request => { const data = await (await request(path)).json(); const history = await (await request(`${path}/history?limit=100`)).json(); return { ...data, history: history.history }; } });
  const [choice, setChoice] = useState<Choice | null>(null);
  useEffect(() => { setChoice(editor.snapshot?.rsvp.response ?? null); }, [editor.snapshot]);
  const state = editor.snapshot; const unsaved = !!choice && choice !== state?.rsvp.response;
  return <Card aria-labelledby="rsvp-title" className="participant-rsvp">
    <p className="eyebrow">Your place in the plan</p><h2 id="rsvp-title">Your RSVP</h2>
    <p>{state?.rsvp.response ? `Saved response: ${labels[state.rsvp.response]}` : state ? 'You have not responded yet.' : 'Your saved response will appear here.'}</p>
    {state && <form onSubmit={event => { event.preventDefault(); if (choice && state.canRespond) void editor.submit(() => ({ response: choice, expectedVersion: state.rsvp.version, requestId: crypto.randomUUID() })); }}>
      <fieldset disabled={editor.locked || !state.canRespond} aria-describedby="rsvp-state">
        <legend>Will you join us?</legend>
        <div className="rsvp-choices">{(['YES','MAYBE','NO'] as Choice[]).map(value => <label className="choice participant-choice" key={value}>
          <input type="radio" name="rsvp" value={value} checked={choice === value} required onChange={() => { if (editor.edit()) setChoice(value); }} />{labels[value]}
        </label>)}</div>
      </fieldset>
      <p id="rsvp-state" className="selection-state">{unsaved ? 'Unsaved response — save when you are ready.' : choice ? 'This is your saved response.' : 'Choose a response to continue. Nothing is selected for you.'}</p>
      {state.canRespond && <Button variant="primary" type="submit" disabled={!choice || (editor.locked && !editor.unresolved)}>{editor.unresolved ? 'Retry same RSVP' : editor.phase === 'saving' ? 'Saving…' : 'Save RSVP'}</Button>}
      {!state.canRespond && <p className="restriction">This event no longer accepts RSVP changes. Your saved response is retained.</p>}
    </form>}
    <Feedback tone={editor.feedback.tone}>{editor.feedback.message}</Feedback>
    <Button disabled={editor.locked} onClick={() => void editor.refresh()}>Refresh RSVP</Button>
    {state && <details className="response-history"><summary>Response history</summary>
      {state.history.length ? <ol>{state.history.map(row => <li key={row.id}>{row.response} — {new Date(row.recordedAt).toLocaleString()} (your local time)</li>)}</ol> : <p>No responses recorded yet.</p>}
      {state.history.length === 100 && <p>Showing the first 100 history entries.</p>}
    </details>}
  </Card>;
}
