import { describe, expect, test, vi } from 'vitest';

const twoFactor = require('./twoFactor');

const run = async (user, body) => {
  const req = {
    user,
    body,
    header: () => '/back',
    flash: vi.fn(),
    session: {},
    client: { clientId: 'c' },
    ip: '127.0.0.1',
    headers: {},
  };
  const res = { redirect: vi.fn() };
  const next = vi.fn();
  await twoFactor.post(req, res, next);
  return { res, next };
};

describe('POST /auth/two-factor', () => {
  test('user without a 2FA secret is rejected without throwing', async () => {
    const { res } = await run(
      { twoFactorToken: null },
      { twoFactorToken: '123456' }
    );
    expect(res.redirect).toHaveBeenCalledWith('/back');
  });

  test('array token is rejected without throwing', async () => {
    const { res } = await run(
      { twoFactorToken: 'ABCDEFGH' },
      { twoFactorToken: ['1'] }
    );
    expect(res.redirect).toHaveBeenCalledWith('/back');
  });
});
