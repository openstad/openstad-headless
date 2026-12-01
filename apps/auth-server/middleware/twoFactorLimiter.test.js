import { createRequire } from 'module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const [setKey, limiter] = require('./twoFactorLimiter');

const attempt = (userId, sessionId) =>
  new Promise((resolve) => {
    const req = {
      user: { id: userId },
      client: { clientId: 'c' },
      session: { id: sessionId },
      ip: '127.0.0.1',
      app: { get: () => undefined },
      headers: {},
      flash: vi.fn(),
    };
    const res = {
      redirect: () => resolve('blocked'),
      setHeader: () => {},
      getHeader: () => undefined,
      status: () => res,
      send: () => resolve('blocked'),
    };
    setKey(req, res, () => limiter(req, res, () => resolve('allowed')));
  });

describe('twoFactorLimiter', () => {
  it('blocks the 6th attempt for a user, even from a fresh session', async () => {
    for (let i = 0; i < 5; i++) {
      expect(await attempt(42, `s${i}`)).toBe('allowed');
    }
    expect(await attempt(42, 'another-session')).toBe('blocked');
    expect(await attempt(43, 'other-user')).toBe('allowed');
  });
});
