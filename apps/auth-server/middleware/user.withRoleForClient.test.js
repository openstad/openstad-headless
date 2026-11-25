import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const clientAuth = require('../utils/clientAuth');
const userMw = require('./user');

const run = (req) =>
  new Promise((resolve) => userMw.withRoleForClient(req, {}, resolve));

describe('userMw.withRoleForClient', () => {
  afterEach(() => vi.restoreAllMocks());

  it('does not seed clientAuth for the admin client', async () => {
    vi.spyOn(clientAuth, 'resolveRoleForClient').mockResolvedValue('admin');
    const req = {
      user: { id: 1 },
      client: { id: 1, clientId: 'admin' },
      session: {},
    };

    await run(req);

    expect(req.session.clientAuth?.['1']).toBeUndefined();
  });

  it('still creates clientAuth for a non-admin client', async () => {
    vi.spyOn(clientAuth, 'resolveRoleForClient').mockResolvedValue('member');
    const req = {
      user: { id: 1 },
      client: { id: 5, clientId: 'c' },
      session: {},
    };

    await run(req);

    expect(req.session.clientAuth['5'].role).toBe('member');
  });
});
