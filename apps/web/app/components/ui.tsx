"use client";
import { useEffect, useId, useState, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import Link from 'next/link';
const classes = (...values: (string | undefined)[]) => values.filter(Boolean).join(' ');
export function Button({ variant = 'secondary', className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'destructive' }) {
  return <button type={type} className={classes('button', variant === 'destructive' ? 'danger' : variant, className)} {...props} />;
}
export function Container({ size = 'wide', className, ...props }: HTMLAttributes<HTMLElement> & { size?: 'wide' | 'reading' | 'compact' }) {
  return <main tabIndex={-1} className={classes('container', `container-${size}`, className)} {...props} />;
}
export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) { return <section className={classes('panel', className)} {...props} />; }
export function Heading({ level = 1, ...props }: HTMLAttributes<HTMLHeadingElement> & { level?: 1 | 2 | 3 }) {
  const Tag = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3'; return <Tag {...props} />;
}
export type Tone = 'neutral' | 'success' | 'warning' | 'error' | 'info';
export function Badge({ tone = 'neutral', className, ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={classes('badge', `tone-${tone}`, className)} {...props} />;
}
export type FeedbackState = { message: string; tone: Tone };
// Both channels exist before content is populated. Roles/priorities never change,
// and only one channel contains the visible message at a time.
export function Feedback({ tone = 'info', children, className, ...props }: Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'aria-live'> & { tone?: Tone }) {
  const [announcement, setAnnouncement] = useState<{ tone: Tone; content: ReactNode }>({ tone: 'info', content: null });
  useEffect(() => { setAnnouncement({ tone, content: children }); }, [tone, children]);
  return <div className="feedback-regions" {...props}>
    <p role="status" aria-live="polite" aria-atomic="true" className={classes('feedback', `tone-${announcement.tone}`, className)}>{announcement.tone !== 'error' ? announcement.content : null}</p>
    <p role="alert" aria-live="assertive" aria-atomic="true" className={classes('feedback', 'tone-error', className)}>{announcement.tone === 'error' ? announcement.content : null}</p>
  </div>;
}
export function Field({ label, hint, error, id, 'aria-describedby': describedBy, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string }) {
  const generated = useId(); const inputId = id ?? generated;
  const description = [describedBy, hint ? `${inputId}-hint` : '', error ? `${inputId}-error` : ''].filter(Boolean).join(' ') || undefined;
  return <div className="field"><label htmlFor={inputId}>{label}</label><input {...props} id={inputId} aria-describedby={description} aria-invalid={error ? true : props['aria-invalid']} />
    {hint && <small id={`${inputId}-hint`}>{hint}</small>}{error && <Feedback id={`${inputId}-error`} tone="error">{error}</Feedback>}</div>;
}
export function Navigation({ className, ...props }: HTMLAttributes<HTMLElement> & { 'aria-label': string }) {
  return <nav className={classes('actions', className)} {...props} />;
}
export function AppHeader({ children, subtitle = 'Less chasing. More doing.' }: { children?: ReactNode; subtitle?: string }) {
  return <><a className="skip" href="#content">Skip to content</a><header className="topbar"><Link className="brand" href="/"><img src="/group.svg" alt="" width="34" height="34" />GroupOS<span>{subtitle}</span></Link>{children}</header></>;
}
