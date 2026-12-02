import { Paragraph } from '@utrecht/component-library-react';
import React from 'react';

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; message?: string }
  | { kind: 'error'; message: string };

export const idle: SaveState = { kind: 'idle' };

export function errorMessageOf(err: unknown, fallback: string) {
  const anyErr = err as any;
  return (
    anyErr?.responseBody?.error ||
    anyErr?.responseBody?.message ||
    (typeof anyErr?.message === 'string' && anyErr.message.length < 200
      ? anyErr.message
      : '') ||
    fallback
  );
}

// One live region per section: screen readers hear 'Opgeslagen' or the error
// without the focus moving.
export function SaveStatus({ state }: { state: SaveState }) {
  let text = '';
  if (state.kind === 'saving') text = 'Bezig met opslaan…';
  if (state.kind === 'saved') text = state.message || 'Opgeslagen';
  if (state.kind === 'error') text = state.message;
  return (
    <div
      className={`account-save-status account-save-status--${state.kind}`}
      role={state.kind === 'error' ? 'alert' : 'status'}
      aria-live={state.kind === 'error' ? 'assertive' : 'polite'}>
      {text ? <Paragraph>{text}</Paragraph> : null}
    </div>
  );
}
