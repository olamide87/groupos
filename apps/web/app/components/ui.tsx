"use client";
import { useId, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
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
// Keep a live region mounted before changing its message; empty regions are visually hidden.
export function Feedback({ tone = 'info', className, ...props }: HTMLAttributes<HTMLParagraphElement> & { tone?: Tone }) {
  return <p role={tone === 'error' ? 'alert' : 'status'} aria-live={tone === 'error' ? 'assertive' : 'polite'} className={classes('feedback', `tone-${tone}`, className)} {...props} />;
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
  return <><a className="skip" href="#content">Skip to content</a><header className="topbar"><Link className="brand" href="/">GroupOS<span>{subtitle}</span></Link>{children}</header></>;
}
