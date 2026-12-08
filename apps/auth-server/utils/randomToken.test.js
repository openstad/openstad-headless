import { describe, expect, test, vi } from 'vitest';

const randomToken = require('./randomToken');

describe('randomToken', () => {
  test('returns 32 hex chars and is unique', () => {
    const a = randomToken();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomToken()).not.toBe(a);
  });

  test('does not use Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    randomToken();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
