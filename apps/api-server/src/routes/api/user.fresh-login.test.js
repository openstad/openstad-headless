import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../../db');
const authSettings = require('../../util/auth-settings');
const userRouter = require('./user');

const idpUser = { identifier: 'idp-93', provider: 'openstad' };
const owner = { role: 'member', id: 93, projectId: 1, idpUser };
const now = () => Math.floor(Date.now() / 1000);

let row;
const updateUser = vi.fn(async ({ userData }) => ({ ...userData, idpUser }));

db.User.scope = () => ({
  findOne: async () => row,
  findAll: async () => [row],
});
db.User.findAll = async () => [row];
db.User.findOne = async () => row;
db.Project.findAll = async () => [{ id: 1 }];
db.Project.findByPk = async (id) => ({ id, config: {} });
authSettings.adapter = async ({ authConfig }) => {
  if (authConfig.provider === 'bogus') throw new Error('Adapter not found');
  return { service: { updateUser } };
};
authSettings.config = async ({ useAuth }) => ({
  provider: useAuth === 'bogus' ? 'bogus' : 'openstad',
});

function createApp(issuedAt) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = owner;
    req.project = { id: 1, config: {} };
    req.sessionIssuedAt = issuedAt;
    next();
  });
  app.use('/project/:projectId(\\d+)/user', userRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

describe('unknown useAuth provider', () => {
  it('answers 400 instead of leaving a rejected promise', async () => {
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    row = db.User.build({ id: 93, projectId: 1, role: 'member', idpUser });
    row.update = vi.fn(async () => row);

    const res = await request(createApp(now()))
      .put('/project/1/user/93?useAuth=bogus')
      .send({ city: 'Utrecht' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    process.off('unhandledRejection', onUnhandled);

    expect(res.status).toBe(400);
    expect(unhandled).toEqual([]);
  });
});

describe('self-service identity changes need a recent login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    row = db.User.build({ id: 93, projectId: 1, role: 'member', idpUser });
    row.update = vi.fn(async () => row);
  });

  const stale = () => now() - 60 * 60;

  it('rejects a password change with an old session token', async () => {
    const res = await request(createApp(stale()))
      .put('/project/1/user/93')
      .send({ password: 'new-secret' });

    expect(res.status).toBe(403);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('rejects a phone number change with an old session token', async () => {
    const res = await request(createApp(stale()))
      .put('/project/1/user/93')
      .send({ phoneNumber: '0612345678' });

    expect(res.status).toBe(403);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('rejects a two-factor reset with an old session token', async () => {
    const res = await request(createApp(stale())).put(
      '/project/1/user/93/reset-two-factor'
    );

    expect(res.status).toBe(403);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('allows the same changes right after a login', async () => {
    const fresh = createApp(now() - 30);
    const pw = await request(fresh)
      .put('/project/1/user/93')
      .send({ password: 'new-secret' });
    const reset = await request(fresh).put(
      '/project/1/user/93/reset-two-factor'
    );

    expect(pw.status).toBe(200);
    expect(reset.status).toBe(200);
  });

  it('still allows profile changes with an old session token', async () => {
    const res = await request(createApp(stale()))
      .put('/project/1/user/93')
      .send({ city: 'Utrecht' });

    expect(res.status).toBe(200);
  });
});
