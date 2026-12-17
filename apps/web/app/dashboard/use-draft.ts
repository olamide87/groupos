'use client';
import { useEffect, useRef } from 'react';
import { api, setDraft } from './api';

// Synchronous registration protects navigation before React renders disabled controls.
export function useDraft() {
  const id = useRef(Symbol('organizer draft'));
  useEffect(() => () => setDraft(id.current, false), []);
  return { run: <T,>(path: string, method: string, body: unknown) => api<T>(path, method, body, id.current), changed: () => setDraft(id.current, true), clear: () => setDraft(id.current, false) };
}
