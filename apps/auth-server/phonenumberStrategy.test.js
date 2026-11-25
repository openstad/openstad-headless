import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('./db');
require('./auth');
const passport = require('passport');

const verify = (token, client, req) =>
  new Promise((resolve) => {
    const strategy = passport._strategy('phonenumber');
    strategy._verify(token, (err, user) => resolve({ err, user }), client, req);
  });

afterEach(() => vi.restoreAllMocks());

describe('phonenumber strategy', () => {
  it('rejects an e-mail login token without touching the user', async () => {
    const find = vi.spyOn(db.LoginToken, 'findOne');
    const { err, user } = await verify('a'.repeat(32));
    expect(err).toBe('Token not found');
    expect(user).toBeUndefined();
    expect(find).not.toHaveBeenCalled();
  });

  it('still accepts a 5 character SMS code', async () => {
    const update = vi.fn().mockResolvedValue({ id: 1 });
    vi.spyOn(db.LoginToken, 'findOne').mockResolvedValue({ userId: 1 });
    vi.spyOn(db.User, 'findOne').mockResolvedValue({ update });
    const { user } = await verify(
      'ab12c',
      { id: 1 },
      { session: { smsPhoneHash: 'h' } }
    );
    expect(update).toHaveBeenCalledWith({ phoneNumberConfirmed: true });
    expect(user).toEqual({ id: 1 });
  });
});
