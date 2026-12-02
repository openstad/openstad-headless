import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  needsAnonymousLogin,
  savePendingComment,
  takePendingComment,
} from './pending-comment';

describe('pending comment', () => {
  let items: Record<string, string>;
  let originalWindow: any;

  beforeEach(() => {
    originalWindow = (global as any).window;
    items = {};
    (global as any).window = {
      sessionStorage: {
        getItem: (key: string) => items[key] ?? null,
        setItem: (key: string, value: string) => {
          items[key] = value;
        },
        removeItem: (key: string) => {
          delete items[key];
        },
      },
    };
  });

  afterEach(() => {
    (global as any).window = originalWindow;
    vi.useRealTimers();
  });

  const target = {
    form: 'documentmap' as const,
    projectId: 2,
    resourceId: 5,
    widgetId: 9,
  };

  test('is handed back once, to the same form of the same widget only', () => {
    savePendingComment(target, { description: 'Meer bankjes graag' });
    expect(takePendingComment({ ...target, widgetId: 10 })).toBeNull();
    expect(takePendingComment({ ...target, form: 'comments' })).toBeNull();
    expect(takePendingComment(target)).toEqual({
      description: 'Meer bankjes graag',
    });
    expect(takePendingComment(target)).toBeNull();
  });

  test('is dropped when the visitor comes back much later', () => {
    vi.useFakeTimers();
    savePendingComment(target, { description: 'Te laat' });
    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(takePendingComment(target)).toBeNull();
    expect(items).toEqual({});
  });

  test('only asks for the anonymous login when the project allows it', () => {
    const visitor = {};
    const anonymous = { id: 3, role: 'anonymous' };
    expect(needsAnonymousLogin(visitor, 'member')).toBe(false);
    expect(needsAnonymousLogin(visitor, 'anonymous')).toBe(true);
    expect(needsAnonymousLogin(anonymous, 'anonymous')).toBe(false);
    expect(needsAnonymousLogin({ id: 4, role: 'member' }, 'anonymous')).toBe(
      false
    );
  });
});
