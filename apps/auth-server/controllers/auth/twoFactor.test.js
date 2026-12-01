import { createRequire } from 'module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const twofactor = require('node-2fa');
const twoFactor = require('./twoFactor');

describe('twoFactor.post', () => {
  it('only accepts the current and adjacent TOTP step', async () => {
    const spy = vi.spyOn(twofactor, 'verifyToken').mockReturnValue(null);
    const req = {
      user: { twoFactorToken: 'secret' },
      body: { twoFactorToken: '123456' },
      client: { clientId: 'c' },
      flash: vi.fn(),
      header: vi.fn(),
      session: {},
    };
    const res = { redirect: vi.fn() };

    await twoFactor.post(req, res, vi.fn());

    expect(spy).toHaveBeenCalledWith('secret', '123456', 1);
    spy.mockRestore();
  });
});
