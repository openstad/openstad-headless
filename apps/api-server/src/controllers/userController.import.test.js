import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');
const ctrl = require('./userController');

const run = async (user) => {
  const referenceLookup = vi.fn(async () => ({ id: 99, projectId: 2 }));
  db.User.findOne = referenceLookup;
  const fetchUserData = vi.fn(async () => ({ idpUser: {} }));
  const req = {
    user,
    body: { idpUser: { identifier: '7', provider: 'openstad' } },
    params: { projectId: '1' },
    authConfig: { provider: 'openstad' },
    adapter: { service: { fetchUserData } },
  };
  const next = vi.fn();
  await ctrl.loadReferenceUserFromIdp(req, {}, next);
  return { err: next.mock.calls[0][0], referenceLookup, fetchUserData };
};

describe('loadReferenceUserFromIdp', () => {
  it('refuses a project admin importing an identity from another project', async () => {
    const { err, referenceLookup, fetchUserData } = await run({
      role: 'admin',
      id: 1,
    });

    expect(err.status).toBe(403);
    expect(referenceLookup).not.toHaveBeenCalled();
    expect(fetchUserData).not.toHaveBeenCalled();
  });

  it('allows a superuser', async () => {
    const { err, fetchUserData } = await run({ role: 'superuser', id: 1 });

    expect(err).toBeUndefined();
    expect(fetchUserData).toHaveBeenCalled();
  });
});
