'use client';
import { useEffect, useRef, useState } from 'react';
import type { FeedbackState } from '../components/ui';

export type ParticipantBoundary = { onUnavailable: () => void; onLock: (id: string, locked: boolean) => void };
export type Request = (url: string) => Promise<Response>;
type Phase = 'ready' | 'loading' | 'saving' | 'unknown' | 'refresh-failed';
class AccessUnavailable extends Error {}

// One editor owns one pending intent. It cannot be replaced or paged away while
// unresolved. Reads after a confirmed write never retry the mutation.
export function useParticipantEditor<S, P>({ id, initial, load, path, saved, onUnavailable, onLock }: ParticipantBoundary & {
  id: string; initial: S | null; load: (request: Request) => Promise<S>; path: string; saved: string;
}) {
  const [snapshot, setSnapshot] = useState<S | null>(initial);
  const [phase, setPhase] = useState<Phase>(initial ? 'ready' : 'loading');
  const [feedback, setFeedback] = useState<FeedbackState>({ message: initial ? '' : 'Loading your saved response…', tone: 'info' });
  const pending = useRef<P | null>(null); const busy = useRef(false); const alive = useRef(true); const generation = useRef(0);
  const confirmed = useRef(false);
  const callbacks = useRef({ load, onUnavailable, onLock }); callbacks.current = { load, onUnavailable, onLock };
  const locked = phase === 'saving' || phase === 'loading' || phase === 'unknown';
  useEffect(() => { callbacks.current.onLock(id, locked); }, [id, locked]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current++; busy.current = false; callbacks.current.onLock(id, false); }; }, [id]);
  function deny() { if (alive.current) { generation.current++; setSnapshot(null); callbacks.current.onUnavailable(); } }
  async function request(url: string) {
    const response = await fetch(url, { cache: 'no-store' });
    if ([401, 403, 404].includes(response.status)) { deny(); throw new AccessUnavailable(); }
    if (!response.ok) throw new Error('Unable to refresh');
    return response;
  }
  async function read(ticket: number) {
    try {
      const next = await callbacks.current.load(request);
      if (!alive.current || ticket !== generation.current) return false;
      setSnapshot(next); setPhase('ready'); return true;
    } catch (error) {
      if (!alive.current || ticket !== generation.current || error instanceof AccessUnavailable) return false;
      setSnapshot(null); setPhase('refresh-failed');
      setFeedback({ tone: 'warning', message: confirmed.current ? `${saved} Refresh failed; refresh the saved state before making another change.` : 'Unable to refresh your saved state. Refresh before making another change.' });
      return false;
    }
  }
  async function refresh() {
    if (busy.current || pending.current) return;
    busy.current = true; const ticket = ++generation.current;
    setPhase('loading'); setFeedback({ message: 'Refreshing saved state…', tone: 'info' });
    try { if (await read(ticket)) setFeedback({ message: confirmed.current ? saved : '', tone: confirmed.current ? 'success' : 'info' }); }
    finally { if (ticket === generation.current) busy.current = false; }
  }
  useEffect(() => { if (!initial) void refresh(); }, []);
  async function submit(makePayload: () => P) {
    if (busy.current || !snapshot || phase === 'refresh-failed') return;
    busy.current = true; const ticket = ++generation.current;
    pending.current ??= makePayload(); confirmed.current = false;
    setPhase('saving'); setFeedback({ message: 'Saving your response…', tone: 'info' });
    try {
      const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GroupOS-Request': '1' }, body: JSON.stringify(pending.current) });
      if (!alive.current || ticket !== generation.current) return;
      if ([401,403,404].includes(response.status)) { pending.current = null; deny(); return; }
      if (response.status === 409) {
        pending.current = null;
        const ok = await read(ticket);
        if (ok) setFeedback({ message: 'The response or event changed. Review the refreshed choices before submitting again.', tone: 'warning' });
        else if (alive.current && ticket === generation.current) setFeedback({ message: 'The response or event changed, so this save was rejected. Refresh failed; refresh the saved state before trying again.', tone: 'warning' });
        return;
      }
      if (response.status >= 500) throw new Error('Uncertain outcome');
      if (!response.ok) { pending.current = null; setPhase('ready'); setFeedback({ message: 'This response could not be accepted. Review your choices and try again.', tone: 'error' }); return; }
      // HTTP success confirms the mutation even if parsing or subsequent GET fails.
      pending.current = null; confirmed.current = true;
      if (await read(ticket)) setFeedback({ message: saved, tone: 'success' });
    } catch {
      if (!alive.current || ticket !== generation.current) return;
      setPhase('unknown'); setFeedback({ message: 'We could not confirm the save. Retry the same response before changing your choices. Your original request is preserved.', tone: 'warning' });
    } finally { if (ticket === generation.current) busy.current = false; }
  }
  function edit() {
    if (busy.current || pending.current) return false;
    confirmed.current = false; setFeedback({ message: '', tone: 'info' }); return true;
  }
  return { snapshot, phase, feedback, refresh, submit, edit, locked, unresolved: phase === 'unknown' };
}
