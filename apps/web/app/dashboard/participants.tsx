'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, getActiveMutations, dateLabel, messageOf, type Outing, type Counts } from './api';
import { useDraft } from './use-draft';
import { Confirm, Notice, Pager } from './forms';
type Participant = { id: string; displayName: string; rsvp: { response: string | null; version: number } };
type Invitation = { id: string; participantId: string; expiresAt: string; revokedAt: string | null; acceptedAt: string | null };
type History = { id: string; response: string; recordedAt: string };
export default function Participants({ event, counts, revision, changed }: { event: Outing; counts: Counts | null; revision: number; changed: () => void }) {
  const [participants, setParticipants] = useState<Participant[]>([]); const [invitations, setInvitations] = useState<Invitation[]>([]); const [offset, setOffset] = useState(0); const [loading, setLoading] = useState(true); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<{ url: string; id: string; expiresAt: string; hideAt: number; verified: boolean } | null>(null); const [selected, setSelected] = useState<Participant | null>(null);
  const draft = useDraft(); const issuing = useRef(false); const alive = useRef(true); const secretEpoch = useRef(0);
  useEffect(() => { alive.current = true; const clear = () => { secretEpoch.current++; setSecret(null); }; const hide = () => { if (document.hidden) clear(); }; window.addEventListener('groupos-operation-uncertain', clear); document.addEventListener('visibilitychange', hide); return () => { alive.current = false; secretEpoch.current++; window.removeEventListener('groupos-operation-uncertain', clear); document.removeEventListener('visibilitychange', hide); }; }, []);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let active = true; setLoading(true); setAvailable(false); setParticipants([]); setInvitations([]); setSelected(null); setMessage('');
    Promise.all([api<{ participants: Participant[] }>(`/events/${event.id}/rsvps?limit=20&offset=${offset}`), api<{ invitations: Invitation[] }>(`/events/${event.id}/invitations`)]).then(([p, i]) => {
      if (!active) return;
      setParticipants(p.participants); setInvitations(i.invitations); setAvailable(true);
      setSecret(current => { const metadata = i.invitations.find(invitation => invitation.id === current?.id); return metadata && !metadata.revokedAt && !metadata.acceptedAt && new Date(metadata.expiresAt) > new Date() && current ? { ...current, verified: true } : null; });
    }).catch(error => { if (active) { setSecret(null); setMessage(messageOf(error)); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [event.id, offset, revision]);
  useEffect(() => { if (!secret) return; const timer = setTimeout(() => setSecret(null), Math.max(0, Math.min(secret.hideAt - Date.now(), new Date(secret.expiresAt).getTime() - Date.now()))); const hide = () => { if (document.hidden) setSecret(null); }; document.addEventListener('visibilitychange', hide); return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', hide); }; }, [secret]);
  useEffect(() => { if (event.status !== 'OPEN') setSecret(null); }, [event.status]);
  async function issue(body: unknown) {
    if (issuing.current) throw new Error('Invitation issuance is already in progress.');
    issuing.current = true; const epoch = secretEpoch.current; setBusy(true); setSecret(null); setMessage('');
    try { const result = await draft.run<{ invitation: Invitation; invitationUrl: string }>(`/events/${event.id}/invitations`, 'POST', body); if (!alive.current) return; if (epoch === secretEpoch.current && !document.hidden) setSecret({ url: result.invitationUrl, id: result.invitation.id, expiresAt: result.invitation.expiresAt, hideAt: Date.now() + 120000, verified: false }); draft.clear(); changed(); }
    catch (error) { const failure = new Error(`${messageOf(error)} Refresh before retrying: an interrupted request may already have created a participant or replaced a link.`); setMessage(failure.message); throw failure; }
    finally { issuing.current = false; if (alive.current) setBusy(false); }
  }
  async function add(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget; const values = new FormData(form); try { await issue({ displayName: values.get('displayName'), expiresInHours: Number(values.get('hours')) }); form.reset(); } catch { /* issue reports the error; retain entered values for recovery. */ } }
  async function copy() { try { if (secret) await navigator.clipboard.writeText(secret.url); setMessage('Invitation link copied. Share it only with the intended participant.'); } catch { setMessage('Clipboard unavailable. Select and copy the link manually.'); } }
  return <section className="people-workspace" aria-label="Participants"><div className="heading"><div><h2 id="workspace-section-heading" tabIndex={-1}>Your group</h2><p className="muted">Follow up on outstanding responses. No messages are sent from this dashboard.</p></div></div>
    {counts ? (
      <section className="people-metrics" aria-label="Group summary">
        <div className="panel">
          <strong>{counts.total}</strong>
          <span>Total participants</span>
        </div>
        <div className="panel">
          <strong>{counts.pending}</strong>
          <span>Outstanding RSVPs</span>
        </div>
      </section>
    ) : (
      <p className="muted">Attendance summary temporarily unavailable.</p>
    )}
    {event.status === 'OPEN' && <form className="panel inline-form" onChange={draft.changed} onSubmit={add}><label>Participant name<input name="displayName" disabled={busy} required maxLength={120} /></label><label>Link validity (hours)<input name="hours" disabled={busy} type="number" min={1} max={168} defaultValue={72} required /></label><button className="primary" disabled={busy || loading || !available}>{busy ? 'Creating…' : 'Generate invitation'}</button><button type="reset" disabled={busy} onClick={draft.clear}>Discard participant edits</button></form>}
    {secret?.verified && available && !loading && <section className="panel secret" aria-label="New invitation link"><h3>Copy this private link now</h3><p>Shown once, hidden after two minutes or when you leave this view. Anyone with this link can accept the invitation.</p><label htmlFor="new-invitation-url">Invitation link</label><textarea id="new-invitation-url" readOnly value={secret.url} onFocus={e => e.currentTarget.select()} /><div className="actions"><button onClick={copy}>Copy invitation link</button><button onClick={() => setSecret(null)}>Hide link</button></div></section>}
    <button disabled={busy} onClick={() => { if (!getActiveMutations()) changed(); }}>Refresh people</button><Notice message={message} />{loading ? <p role="status">Loading participants…</p> : !available ? null : !participants.length ? <div className="panel empty">No participants on this page. Open the event and generate an invitation to add someone.</div> : <div className="participant-list">{participants.map(participant => {
      const invitation = invitations.find(i => i.participantId === participant.id);
      const status = !invitation ? 'No recent invitation metadata' : invitation.revokedAt ? 'Revoked' : new Date(invitation.expiresAt) <= new Date() ? 'Expired' : invitation.acceptedAt ? 'Accepted' : 'Awaiting acceptance';
      return <article className="panel participant" key={participant.id}><div><h3>{participant.displayName}</h3><p><span className="badge">{participant.rsvp.response === 'YES' ? 'Going' : participant.rsvp.response === 'NO' ? 'Declined' : participant.rsvp.response === 'MAYBE' ? 'Maybe' : 'RSVP pending'}</span> <span>{status}</span></p>{invitation && <small>Invitation expires {dateLabel(invitation.expiresAt)}</small>}</div><div className="actions"><button onClick={() => setSelected(participant)}>Response history</button>{event.status === 'OPEN' && <Confirm title={`Reissue for ${participant.displayName}`} detail="This replaces all earlier links and ends this participant’s current session. Copy and share the new link yourself." action={() => issue({ participantId: participant.id, expiresInHours: 72 })} done={() => {}} />}{invitation && !invitation.revokedAt && <Confirm title={`Revoke for ${participant.displayName}`} detail="This ends access through this invitation. Existing responses are retained." action={() => api(`/events/${event.id}/invitations/${invitation.id}/revoke`, 'POST', {})} done={() => { setSecret(null); changed(); }} />}</div></article>;
    })}</div>}
    {invitations.length === 100 && <p className="muted">Invitation status uses the 100 most recent invitations. Older metadata may be unavailable; responses are unaffected.</p>}
    <Pager offset={offset} count={participants.length} change={value => { setSecret(null); setOffset(value); }} />
    {selected && <ResponseHistory key={selected.id} eventId={event.id} participant={selected} close={() => setSelected(null)} />}
  </section>;
}
function ResponseHistory({ eventId, participant, close }: { eventId: string; participant: Participant; close: () => void }) {
  const [rows, setRows] = useState<History[]>([]); const [offset, setOffset] = useState(0); const [message, setMessage] = useState('Loading history…');
  useEffect(() => { let active = true; setRows([]); setMessage('Loading history…'); api<{ history: History[] }>(`/events/${eventId}/participants/${participant.id}/rsvp-history?limit=20&offset=${offset}`).then(data => { if (active) { setRows(data.history); setMessage(''); } }).catch(error => { if (active) setMessage(messageOf(error)); }); return () => { active = false; }; }, [eventId, participant.id, offset]);
  return <section className="panel" aria-label="Response history"><div className="heading"><h3>Response history: {participant.displayName}</h3><button onClick={close}>Close history</button></div><Notice message={message} />{!message && !rows.length && <p>No responses recorded.</p>}<ol>{rows.map(row => <li key={row.id}>{row.response} — {dateLabel(row.recordedAt)}</li>)}</ol><Pager offset={offset} count={rows.length} change={setOffset} /></section>;
}
