'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { api, clearOperations, dateLabel, messageOf, getActiveMutations, getOperationVersion, getRecovery, reconcileOperation, subscribeMutations, type Outing, type Counts } from './api';
import { Confirm, EventForm, Notice, Pager } from './forms';
import { eventRow } from './receipts';
import Participants from './participants';
import Polls from './polls';
import Coordination from './coordination';
import Recommendations from './recommendations';
import './dashboard.css';
import { AppHeader, Badge, Button, Navigation } from '../components/ui';

type User = { id: string; name: string };
type WorkspaceSection = 'overview' | 'participants' | 'polls' | 'actions';

function useMutationPending() {
  useSyncExternalStore(
    subscribeMutations,
    getOperationVersion,
    () => 0
  );
  return getActiveMutations() > 0;
}
export default function Dashboard() {
  const mutationPending = useMutationPending();
  const [user, setUser] = useState<User | null>(null); const [checking, setChecking] = useState(true); const [expired, setExpired] = useState(false); const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(''); const [busy, setBusy] = useState(false);
  const [reconciling, setReconciling] = useState(false); const recoveryBusy = useRef(false);
  const recovery = getRecovery();
  const sessionCheck = useRef(0);
  async function reconcile() {
    if (recoveryBusy.current) return; recoveryBusy.current = true; setReconciling(true);
    try { if (await reconcileOperation()) window.location.reload(); }
    catch (error) { setMessage(`Reconciliation failed. ${messageOf(error)}`); }
    finally { recoveryBusy.current = false; setReconciling(false); }
  }
  async function check() { const ticket = ++sessionCheck.current; clearOperations(); setUser(null); setChecking(true); setMessage(''); try { const result = await api<{ user: User }>('/auth/me'); if (ticket === sessionCheck.current) { setUser(result.user); setExpired(false); } } catch (error) { if (ticket === sessionCheck.current) setMessage(messageOf(error)); } finally { if (ticket === sessionCheck.current) setChecking(false); } }
  useEffect(() => {
    const expire = () => { sessionCheck.current++; setChecking(false); setUser(null); setExpired(true); setSelected(''); };
    window.addEventListener('groupos-session-expired', expire);
    const id = new URLSearchParams(window.location.search).get('event'); if (id && /^[0-9a-f-]{36}$/i.test(id)) setSelected(id);
    check(); return () => { sessionCheck.current++; clearOperations(); window.removeEventListener('groupos-session-expired', expire); };
  }, []);
  function select(id: string) { if (getActiveMutations()) return; setSelected(id); window.history.replaceState(null, '', id ? `/dashboard?event=${encodeURIComponent(id)}` : '/dashboard'); }
  async function logout() { if (getActiveMutations()) return; setBusy(true); setMessage(''); try { await api('/auth/logout', 'POST', {}); setUser(null); setSelected(''); window.location.assign('/account'); } catch (error) { setMessage(messageOf(error)); } finally { setBusy(false); } }
  return <div className="dashboard" onClickCapture={event => { const link = (event.target as Element).closest('a'); if (getActiveMutations() && link && !link.getAttribute('href')?.startsWith('#')) { event.preventDefault(); event.stopPropagation(); } }}><AppHeader subtitle="Organizer workspace"><Navigation aria-label="Organizer navigation"><Link href="/dashboard" onClick={event => { event.preventDefault(); select(''); }}>My events</Link>{user && <Button disabled={busy || mutationPending} onClick={logout}>Sign out</Button>}</Navigation></AppHeader>
    <main tabIndex={-1} id="content" className="workspace">
      {checking ? <p role="status">Checking your session…</p> : !user ? <section className="panel"><h1>{expired ? 'Sign in to continue' : 'Unable to load your workspace'}</h1><Notice message={message || 'Your session has ended. Private event details have been cleared.'} /><Link className="button primary" href="/account">Sign in or register</Link><button onClick={check}>Check session again</button></section> : <>
        <Notice message={message} />
        <Notice message={recovery?.message ?? (mutationPending ? 'Finish your update or explicitly discard form edits before navigating or refreshing.' : '')} />
        {recovery && <div className="panel"><p>Review the current records before deciding whether another update is needed. This does not retry the update. Reloading discards local edits and private links.</p><button disabled={reconciling} onClick={() => void reconcile()}>Reconcile server state and discard local edits</button></div>}
        <fieldset className="workspace-content" disabled={!!recovery}>{selected ? <EventOverview key={selected} id={selected} back={() => select('')} /> : <Events name={user.name} select={select} />}</fieldset>
      </>}
    </main><footer className="workspace muted">GroupOS · Make room for getting together.</footer></div>;
}
function Events({ name, select }: { name: string; select: (id: string) => void }) {
  const [events, setEvents] = useState<Outing[]>([]); const [offset, setOffset] = useState(0); const [loading, setLoading] = useState(true); const [message, setMessage] = useState(''); const [creating, setCreating] = useState(false);
  const [verifiedOffset, setVerifiedOffset] = useState<number | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setEvents([]);
    setMessage('');
    setVerifiedOffset(null);
    api<{ events: Outing[]; offset: number; limit: number }>(`/events?limit=20&offset=${offset}`)
      .then(data => {
        if (!active) return;
        if (data?.offset !== offset || data.limit !== 20 || !Array.isArray(data.events)
          || data.events.length > 20 || !data.events.every(row => eventRow(row))) {
          throw new Error('Unable to verify your event list. Please try again.');
        }
        setEvents(data.events);
        setVerifiedOffset(offset);
      })
      .catch(error => { if (active) setMessage(messageOf(error) || 'Unable to load events.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [offset, retry]);
  const first = verifiedOffset === 0 && offset === 0 && !events.length && !loading && !message;
  return <><div className="heading"><div><p className="eyebrow">YOUR PLANS, TOGETHER</p><h1>Hello, {name}.</h1><p className="muted">{first ? 'Start with a name. Your group can help choose the rest.' : 'A clear view of every outing and every response.'}</p></div><button className="primary" disabled={creating} onClick={() => { if (!getActiveMutations()) setCreating(true); }}>Create event</button></div>
    {creating && <EventForm saved={event => select(event.id)} close={() => setCreating(false)} />}
    <h2>My events</h2><Notice message={message} />{loading ? <p role="status">Loading events…</p> : message || verifiedOffset !== offset ? null : first ? !creating && <section className="panel first-plan">
      <h3>No events here yet</h3>
      <ol>
        <li><strong>Create your first event</strong><p>Add a title and any details you know. Save a draft or open it for responses.</p></li>
        <li><strong>Invite your group</strong><p>In People, generate a private link for each guest and share it yourself.</p></li>
        <li><strong>Make decisions together</strong><p>Poll dates, budgets and activities in Decisions. Track RSVPs in Overview and follow up in Action Center.</p></li>
      </ol>
    </section> : !events.length ? <p>No more events on this page.</p> : <div className="event-grid">{events.map(event => <article className="panel event-card" key={event.id}><Badge className={event.status.toLowerCase()}>{{ DRAFT: 'Draft', OPEN: 'Open for responses', FINALIZED: 'Finalized', CANCELLED: 'Cancelled' }[event.status]}</Badge><h3><button className="text-button" onClick={() => select(event.id)}>{event.title}</button></h3><p>{event.location || 'Location to be decided'}</p><p className="muted">{event.startsAt ? new Date(event.startsAt).toLocaleString(undefined, { timeZone: event.timeZone }) : 'Date to be decided'} · {event.timeZone}</p><button onClick={() => select(event.id)}>Open event</button></article>)}</div>}
    {(offset > 0 || events.length === 20) && <Pager offset={offset} count={events.length} change={setOffset} />}{message && <button onClick={() => setRetry(value => value + 1)}>Retry loading events</button>}</>;
}
function EventOverview({ id, back }: { id: string; back: () => void }) {
  const [event, setEvent] = useState<Outing | null>(null); const [counts, setCounts] = useState<Counts | null>(null); const [message, setMessage] = useState(''); const [loading, setLoading] = useState(true); const [editing, setEditing] = useState(false); const [tab, setTab] = useState<WorkspaceSection>('overview'); const [revision, setRevision] = useState(0);
  const request = useRef(0);
  const mutationPending = useMutationPending();
  const focusSection = useRef(false);
  useEffect(() => { if (focusSection.current) { document.getElementById('workspace-section-heading')?.focus(); focusSection.current = false; } }, [tab]);

  function selectSection(section: string) {
    if (getActiveMutations() || editing) return;
    if (section === 'overview' ||
        section === 'participants' ||
        section === 'polls' ||
        section === 'actions') {
      focusSection.current = true; setTab(section);
    }
  }
  const [coordinationRevision, setCoordinationRevision] = useState(0);
  const [peopleRevision, setPeopleRevision] = useState(0);
  const summaryRequest = useRef(0);

  async function refreshPeople() {
    const ticket = ++summaryRequest.current;
    const eventTicket = request.current;

    setPeopleRevision(value => value + 1);
    setCoordinationRevision(value => value + 1);
    setCounts(null);
    setMessage('');

    try {
      const summary = await api<{ counts: Counts }>(
        `/events/${id}/rsvps?limit=1`
      );

      if (
        ticket === summaryRequest.current &&
        eventTicket === request.current
      ) {
        setCounts(summary.counts);
      }
    } catch (error) {
      if (
        ticket === summaryRequest.current &&
        eventTicket === request.current
      ) {
        setMessage(
          `Attendance summary unavailable. ${messageOf(error)}`
        );
      }
    }
  }
  async function load() {
    const version = ++request.current; setLoading(true); setEvent(null); setCounts(null); setMessage(''); setEditing(false);
    try {
      const [data, summary] = await Promise.all([api<{ event: Outing }>(`/events/${id}`), api<{ counts: Counts }>(`/events/${id}/rsvps?limit=1`)]);
      if (version === request.current) { setEvent(data.event); setCounts(summary.counts); }
    } catch (error) { if (version === request.current) { setEvent(null); setCounts(null); setMessage(messageOf(error)); } }
    finally { if (version === request.current) setLoading(false); }
  }
  useEffect(() => { load(); return () => { request.current++; }; }, [id, revision]);
  const refresh = () => setRevision(value => value + 1);
  const responded = counts ? counts.total - counts.pending : 0; const rate = counts?.total ? Math.round(responded / counts.total * 100) : 0;
  return <><button className="text-button" disabled={mutationPending} onClick={() => { if (!getActiveMutations()) back(); }}>← All events</button><Notice message={message} />{loading && <p role="status">Refreshing event…</p>}{!event ? !loading && <button onClick={load}>Retry event</button> : <fieldset className="event-content" disabled={loading} aria-label="Event workspace" aria-busy={loading}>
    <div className="heading"><div><Badge className={event.status.toLowerCase()}>{{ DRAFT: 'Draft', OPEN: 'Open for responses', FINALIZED: 'Finalized', CANCELLED: 'Cancelled' }[event.status]}</Badge><h1>{event.title}</h1><p className="muted">{event.location || 'Location to be decided'} · {event.timeZone}</p><p>{event.startsAt ? new Date(event.startsAt).toLocaleString(undefined, { timeZone: event.timeZone }) : 'Date to be decided'} ({event.timeZone})</p></div><div className="actions"><button disabled={mutationPending} onClick={() => { if (!getActiveMutations()) refresh(); }}>Refresh event</button>{['DRAFT', 'OPEN'].includes(event.status) && <button disabled={mutationPending} onClick={() => { if (!getActiveMutations()) setEditing(true); }}>Edit event</button>}</div></div>
    {editing && <EventForm current={event} close={() => setEditing(false)} saved={updated => { setEvent(updated); setEditing(false); refresh(); }} />}
    <nav id="event-sections" tabIndex={-1} className="tabs" aria-label="Event sections">
      {([
        ['overview', 'Overview'],
        ['participants', 'People'],
        ['polls', 'Decisions'],
        ['actions', 'Action Center']
      ] as const).map(([section, label]) => (
        <button
          key={section}
          aria-pressed={tab === section}
          disabled={mutationPending || loading || editing}
          onClick={() => selectSection(section)}
        >
          {label}
        </button>
      ))}
    </nav>

    {mutationPending && (
      <p role="status">
        An update is in progress. Please wait before switching sections.
      </p>
    )}

    {!loading && tab === 'overview' && (
      <div className="overview-workspace">
        {counts && (
          <section className="panel attendance-summary" aria-label="RSVP summary">
            <h2 id="workspace-section-heading" tabIndex={-1}>Attendance</h2>

            <div className="attendance-heading">
              <strong className="attendance-rate">{rate}%</strong>
              <div>
                <strong>RSVP participation</strong>
                <p>{responded} of {counts.total} responded</p>
              </div>
            </div>

            <progress
              className="attendance-progress"
              aria-label="RSVP participation"
              value={responded}
              max={Math.max(counts.total, 1)}
            />

            <div className="attendance-grid">
              {([
                ['YES', 'Going'],
                ['MAYBE', 'Maybe'],
                ['NO', 'Declined'],
                ['pending', 'Outstanding RSVPs']
              ] as const).map(([key, label]) => (
                <div className={`attendance-stat ${key.toLowerCase()}`} key={key}>
                  <strong>{counts[key]}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <p className="muted">
              {counts.total === 0
                ? 'No participants have been added yet.'
                : `${counts.total} total participants`}
            </p>
          </section>
        )}
    <section className="panel overview" aria-label="Event overview"><div><h2>At a glance</h2><p className="preserve-lines">{event.description || 'Add a description to help your group plan.'}</p><p>Starts: {dateLabel(event.startsAt)} · Ends: {dateLabel(event.endsAt)} <small>(your local time)</small></p></div>{event.status !== 'CANCELLED' && <Confirm title="Cancel event" detail="This preserves responses but revokes invitations and stops participation. It cannot be reopened." action={() => api(`/events/${id}/cancel`, 'POST', {})} done={refresh} />}</section>
      <section className="panel" aria-label="Workspace overview">
        <h2>Manage your event</h2>
        <p>{event.status === 'DRAFT' ? 'Use Edit event to open your draft for responses before inviting guests.'
          : event.status === 'OPEN' && counts?.total === 0 ? 'Choose Manage participants to create a personal link for each guest. Share each link privately. Use Decisions to poll dates, budgets and activities.'
          : 'Review responses, coordinate decisions and see what needs attention.'}</p>
        <div className="actions">
          <button disabled={mutationPending || editing} onClick={() => selectSection('participants')}>Manage participants</button>
          <button disabled={mutationPending || editing} onClick={() => selectSection('polls')}>Review decisions</button>
          <button disabled={mutationPending || editing} onClick={() => selectSection('actions')}>Open Action Center</button>
        </div>
      </section>
      </div>
    )}

    {!loading && tab === 'participants' && (
      <Participants event={event} counts={counts} revision={revision + peopleRevision} changed={refreshPeople} />
    )}

    {!loading && tab === 'polls' && (
      <Polls event={event} changed={() => setCoordinationRevision(v => v + 1)} />
    )}

    {!loading && tab === 'actions' && (
      <section className="action-workspace" aria-label="Action Center workspace">
        <h2 id="workspace-section-heading" tabIndex={-1}>Action Center</h2>
        <Coordination eventId={id} revision={revision + coordinationRevision} select={selectSection} />
        <Recommendations eventId={id} revision={revision + coordinationRevision} />
      </section>
    )}
  </fieldset>}</>;
}
