'use client';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useDraft } from './use-draft';
import { Feedback } from '../components/ui';
import { api, getActiveMutations, messageOf, type Outing } from './api';

export function Notice({ message }: { message: string }) { return <Feedback tone="warning">{message}</Feedback>; }
export function Pager({ offset, count, size = 20, change }: { offset: number; count: number; size?: number; change: (value: number) => void }) {
  return <nav className="actions" aria-label="Pagination"><button disabled={!offset} onClick={() => { if (!getActiveMutations()) change(offset - size); }}>Previous</button><span>Page {offset / size + 1}</span><button disabled={count < size} onClick={() => { if (!getActiveMutations()) change(offset + size); }}>Next</button></nav>;
}
export function Confirm({ title, detail, action, done }: { title: string; detail: string; action: () => Promise<unknown>; done: () => void }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const submitting = useRef(false);
  async function confirm() { if (submitting.current || getActiveMutations()) return; submitting.current = true; setBusy(true); try { await action(); setOpen(false); done(); } catch (error) { setMessage(messageOf(error)); } finally { submitting.current = false; setBusy(false); } }
  return <div className="confirmation"><button onClick={() => setOpen(true)} disabled={busy}>{title}</button>{open && <div role="group" aria-label={`Confirm ${title}`}><p>{detail}</p><div className="actions"><button className="danger" disabled={busy} onClick={confirm}>Confirm {title.toLowerCase()}</button><button disabled={busy} onClick={() => { setOpen(false); setMessage(''); }}>Keep unchanged</button></div><Notice message={message} /></div>}</div>;
}
export function EventForm({ current, saved, close }: { current?: Outing; saved: (event: Outing) => void; close: () => void }) {
  const formId = useId();
  const draft = useDraft(); const submitting = useRef(false);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (submitting.current) return; submitting.current = true; const values = Object.fromEntries(new FormData(event.currentTarget)); setBusy(true); setMessage('');
    try {
      const data = { title: values.title, description: values.description || null, location: values.location || null, timeZone: values.timeZone, status: values.status,
        startsAt: values.startsAt ? new Date(`${values.startsAt}Z`).toISOString() : null, endsAt: values.endsAt ? new Date(`${values.endsAt}Z`).toISOString() : null };
      const result = await draft.run<{ event: Outing }>(current ? `/events/${current.id}` : '/events', current ? 'PATCH' : 'POST', data); draft.clear(); saved(result.event);
    } catch (error) { setMessage(messageOf(error)); } finally { submitting.current = false; setBusy(false); }
  }
  return <form className="panel form-grid" onChange={draft.changed} onSubmit={submit} aria-label={current ? 'Edit event' : 'Create event'}><fieldset className="operation-fields" disabled={busy}>
    <h2>{current ? 'Edit event' : 'Create an event'}</h2>
    {!current && <p>Only a title is needed to get started. Leave the dates blank to poll your group later. Saving sends no invitations.</p>}
    <label>Event title<input autoFocus={!current} name="title" required maxLength={200} defaultValue={current?.title} /></label>
    <div><label htmlFor={`${formId}-description`}>Description</label><textarea id={`${formId}-description`} name="description" maxLength={4000} defaultValue={current?.description ?? ''} /></div>
    <label>Location<input name="location" maxLength={300} defaultValue={current?.location ?? ''} /></label>
    <div className="columns"><label>Starts at (UTC)<input name="startsAt" type="datetime-local" step="0.001" defaultValue={current?.startsAt?.replace(/Z$/, '')} /></label><label>Ends at (UTC)<input name="endsAt" type="datetime-local" step="0.001" defaultValue={current?.endsAt?.replace(/Z$/, '')} /></label></div>
    <label>Display time zone<input name="timeZone" required maxLength={80} defaultValue={current?.timeZone ?? 'UTC'} placeholder="America/Chicago" /></label>
    <div><label htmlFor={`${formId}-status`}>Event status</label><select id={`${formId}-status`} name="status" defaultValue={current?.status ?? 'DRAFT'}><option value="DRAFT">Draft</option><option value="OPEN">Open for responses</option></select></div>
    <p className="muted">Use UTC for the schedule. The display time zone controls how invitees see it. Open the event before issuing invitations.</p>
    <div className="actions"><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save event'}</button><button type="button" disabled={busy} onClick={() => { draft.clear(); close(); }}>Discard edits</button></div><Notice message={message} /></fieldset>
  </form>;
}
