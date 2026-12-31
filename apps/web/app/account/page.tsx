'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AppHeader, Button, Container, Feedback, Field, Heading, Navigation, type FeedbackState } from '../components/ui';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
type User = { id: string; email: string; name: string };

export default function Account() {
  const [mode, setMode] = useState<Mode>('login');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState>({ message: '', tone: 'info' });
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const reset = fragment.get('reset');
    if (!reset && new URLSearchParams(window.location.search).get('mode') === 'signup') setMode('signup');
    if (reset) {
      setToken(reset); setMode('reset');
      window.history.replaceState(null, '', window.location.pathname);
    }
    fetch('/api/v1/auth/me', { cache: 'no-store' })
      .then(async response => { if (response.ok && !reset) setUser((await response.json()).user); })
      .catch(() => setFeedback({ message: 'Unable to reach GroupOS. Please try again.', tone: 'error' }))
      .finally(() => setChecking(false));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true); setFeedback({ message: '', tone: 'info' });
    try {
      const response = await fetch(`/api/v1/auth/${mode}`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-GroupOS-Request': '1' },
        body: JSON.stringify({ ...values, ...(mode === 'reset' ? { token } : {}) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Unable to complete this request');
      if (data.user) { setUser(data.user); window.location.assign('/dashboard'); }
      setFeedback({ message: data.message ?? 'You are signed in.', tone: 'success' });
      form.reset();
      if (mode === 'signup' || mode === 'reset') { setMode('login'); setToken(''); }
    } catch (error) { setFeedback({ message: error instanceof Error ? error.message : 'Unable to complete this request', tone: 'error' }); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try {
      const response = await fetch('/api/v1/auth/logout', { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-GroupOS-Request': '1' }, body: '{}' });
      if (!response.ok) throw new Error('Unable to sign out. Please try again.');
      setUser(null); setMode('login'); setFeedback({ message: 'You are signed out.', tone: 'success' });
    } catch (error) { setFeedback({ message: error instanceof Error ? error.message : 'Unable to sign out', tone: 'error' }); }
    finally { setBusy(false); }
  }

  const title = { login: 'Welcome back', signup: 'Create your organizer account', forgot: 'Recover your account', reset: 'Choose a new password' }[mode];
  const button = { login: 'Sign in', signup: 'Create account', forgot: 'Send reset instructions', reset: 'Update password' }[mode];
  return <><AppHeader /><Container id="content" size="compact" className="account-start">
    <div className="panel">
    <p className="eyebrow">ORGANIZER ACCOUNT</p>
    <Heading>{user ? `Welcome, ${user.name}` : title}</Heading>
    {checking ? <Feedback>Checking your session…</Feedback> : user ? <section>
      <p>Signed in as {user.email}.</p><p><Link href="/dashboard">Open organizer dashboard</Link></p>
      <Button disabled={busy} onClick={logout}>Sign out</Button>
    </section> : <>
      <p>{{
        signup: 'Create an account to plan your first event. Then sign in to invite your group.',
        login: 'Sign in to manage your events, invitations and polls.',
        forgot: 'Enter your organizer email to request password reset instructions.',
        reset: 'Choose a new password for your organizer account.',
      }[mode]}</p>
      <form key={mode} onSubmit={submit}>
        {mode === 'signup' && <Field label="Name" name="name" autoComplete="name" required maxLength={120} />}
        {mode !== 'reset' && <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />}
        {mode !== 'forgot' && <><Field label="Password" name="password" type="password" required minLength={15} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-describedby="password-hint" /><small id="password-hint">Use 15–128 characters. Spaces and password managers are welcome.</small></>}
        <Button variant="primary" disabled={busy} type="submit">{busy ? 'Please wait…' : button}</Button>
      </form>
      <Navigation aria-label="Account options" className="account-options">
        {(['login', 'signup', 'forgot'] as Mode[]).filter(value => value !== mode).map(value => <Button key={value} disabled={busy} onClick={() => { setMode(value); setFeedback({ message: '', tone: 'info' }); }}>{({ login: 'Sign in', signup: 'Create account', forgot: 'Forgot password?', reset: '' })[value]}</Button>)}
      </Navigation>
    </>}
    <Feedback tone={feedback.tone}>{feedback.message}</Feedback>
  </div>
    {!user && <p className="muted">Joining an event? Open the personal link from your organizer to RSVP and vote without an account.</p>}
  </Container></>;
}
