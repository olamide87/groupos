'use client';
import { AppHeader, Badge, Button, Card, Container, Feedback, Heading, type FeedbackState } from '../components/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import RsvpPanel from './rsvp-panel';
import PollsPanel from './polls-panel';
import './participant.css';
type Details = { event: { title: string; description: string | null; location: string | null; startsAt: string | null; endsAt: string | null; timeZone: string; status: string }; participant: { displayName: string } };
const unavailable = 'Participant access is unavailable. The invitation may have expired or been used. Ask your organizer for a new link.';
export default function Invitation() {
  const [eventId, setEventId] = useState(''); const [token, setToken] = useState(''); const [details, setDetails] = useState<Details | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>({ message: 'Loading invitation…', tone: 'info' });
  const [busy, setBusy] = useState(false); const busyRef = useRef(false); const initialized = useRef(false); const alive = useRef(true); const generation = useRef(0);
  const [locks, setLocks] = useState<Record<string, boolean>>({}); const locked = Object.values(locks).some(Boolean);
  const onLock = useCallback((id: string, value: boolean) => setLocks(current => current[id] === value ? current : { ...current, [id]: value }), []);
  const onUnavailable = useCallback(() => { generation.current++; setDetails(null); setToken(''); setFeedback({ message: unavailable, tone: 'error' }); }, []);
  async function view(id: string, ticket: number) {
    const response = await fetch(`/api/v1/participant/events/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!alive.current || ticket !== generation.current) return;
    if ([401,403,404].includes(response.status)) { onUnavailable(); return; }
    if (!response.ok) throw new Error();
    const data = await response.json(); if (!alive.current || ticket !== generation.current) return;
    setDetails(data); setToken(''); setFeedback({ message: '', tone: 'info' });
  }
  async function refresh(id = eventId) {
    if (busyRef.current || locked) return;
    busyRef.current = true; setBusy(true); setDetails(null); const ticket = ++generation.current;
    setFeedback({ message: 'Checking participant access…', tone: 'info' });
    try { await view(id, ticket); } catch { if (alive.current && ticket === generation.current) setFeedback({ message: 'Unable to load the outing. Check your connection and try checking access again.', tone: 'error' }); }
    finally { if (alive.current) { busyRef.current = false; setBusy(false); } }
  }
  useEffect(() => {
    alive.current = true;
    if (!initialized.current) {
      initialized.current = true;
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const id = fragment.get('event') ?? new URLSearchParams(window.location.search).get('event') ?? '';
      const raw = fragment.get('token') ?? ''; setEventId(id); setToken(raw);
      // Never auto-consume links. The bearer token stays in memory only.
      window.history.replaceState(null, '', `/invite${id ? `?event=${encodeURIComponent(id)}` : ''}`);
      if (raw) setFeedback({ message: 'Accept this invitation to view your outing.', tone: 'info' });
      else if (id) void refresh(id);
      else setFeedback({ message: 'Open the invitation link shared by your organizer.', tone: 'info' });
    }
    return () => { alive.current = false; };
  }, []);
  async function accept() {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); const ticket = ++generation.current;
    setFeedback({ message: 'Accepting your invitation…', tone: 'info' });
    try {
      const response = await fetch(`/api/v1/participant/events/${encodeURIComponent(eventId)}/accept`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GroupOS-Request': '1' }, body: JSON.stringify({ token }) });
      if (!alive.current || ticket !== generation.current) return;
      if (!response.ok) { setFeedback({ message: unavailable, tone: 'error' }); return; }
      setToken(''); await view(eventId, ticket);
    } catch { if (alive.current && ticket === generation.current) setFeedback({ message: 'We could not load your invitation. Check access to see whether acceptance completed. If access is unavailable, ask your organizer for a new link.', tone: 'warning' }); }
    finally { if (alive.current) { busyRef.current = false; setBusy(false); } }
  }
  const date = (value: string) => new Date(value).toLocaleString(undefined, { timeZone: details!.event.timeZone, dateStyle: 'medium', timeStyle: 'short' });
  return <><AppHeader /><Container id="content" size="reading" className="participant-experience">
    {!details ? <Card className="invitation-welcome"><p className="eyebrow">Good plans start together</p><Heading>Your GroupOS invitation</Heading>
      <p className="participant-lead">A little less planning. A little more time together.</p><p>Accept your invitation to see the outing, let your organizer know if you can make it, and share your preferences.</p>
      <p className="reassurance">No account or password required. Your invitation gives you access to your own responses.</p>
    </Card> : <><Card className="event-overview" aria-labelledby="event-title"><Badge tone={details.event.status === 'OPEN' ? 'success' : 'neutral'}>{details.event.status === 'OPEN' ? 'Open for responses' : details.event.status === 'FINALIZED' ? 'Plan finalized' : details.event.status}</Badge>
      <Heading id="event-title">{details.event.title}</Heading><p className="participant-lead">Welcome, {details.participant.displayName}.</p>
      {details.event.description && <p className="event-description">{details.event.description}</p>}
      <dl className="event-facts"><div><dt>Where</dt><dd>{details.event.location || 'Location to be decided'}</dd></div><div><dt>When</dt><dd>{details.event.startsAt ? <>{date(details.event.startsAt)}{details.event.endsAt && <> – {date(details.event.endsAt)}</>}</> : 'Date to be decided'}<small>{details.event.timeZone} · event time zone</small></dd></div></dl>
      <Button disabled={busy || locked} onClick={() => void refresh()}>Refresh outing</Button>
    </Card><RsvpPanel eventId={eventId} onUnavailable={onUnavailable} onLock={onLock} /><PollsPanel eventId={eventId} onUnavailable={onUnavailable} onLock={onLock} /></>}
    <Feedback tone={feedback.tone}>{feedback.message}</Feedback>
    {!details && <div className="invitation-actions">{token && <Button variant="primary" disabled={busy} onClick={() => void accept()}>{busy ? 'Accepting…' : 'Accept invitation'}</Button>}
      {eventId && (!token || feedback.tone === 'warning' || feedback.tone === 'error') && <Button disabled={busy} onClick={() => void refresh()}>Check participant access</Button>}</div>}
  </Container></>;
}
