import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../../db');
const userRouter = require('./user');

let found = true;

function targetUser() {
  return db.User.build({
    id: 2,
    projectId: 1,
    role: 'member',
    name: 'Doelwit Persoon',
    email: 'doelwit@example.com',
    idpUser: { identifier: 'idp-2', provider: 'openstad' },
  });
}

db.User.scope = () => ({
  findOne: async () => (found ? targetUser() : null),
  findAll: async () => [],
});

function createApp(user) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: 1, config: {} };
    next();
  });
  app.use('/project/:projectId(\\d+)/user', userRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const callers = [
  ['an anonymous caller', { role: 'anonymous', id: null }],
  ['another member', { role: 'member', id: 7 }],
];

const routes = [
  ['get', '/project/1/user/2'],
  ['put', '/project/1/user/2'],
  ['delete', '/project/1/user/2'],
  ['get', '/project/1/user/2/two-factor-status'],
  ['put', '/project/1/user/2/reset-two-factor'],
  ['put', '/project/1/user/2/will-anonymize'],
  ['put', '/project/1/user/2/will-anonymizeall'],
];

function send(user, method, url) {
  const req = request(createApp(user))[method](url);
  return method === 'put' ? req.send({ nickName: 'Nieuw' }) : req;
}

describe('user routes do not reveal whether a user exists', () => {
  for (const [label, user] of callers) {
    for (const [method, url] of routes) {
      it(`answers ${label} on ${method.toUpperCase()} ${url} the same for an existing and a missing user`, async () => {
        found = true;
        const existing = await send(user, method, url);
        found = false;
        const missing = await send(user, method, url);

        expect(missing.status).toBe(404);
        expect(existing.status).toBe(missing.status);
        expect(existing.body).toEqual(missing.body);
      });
    }
  }
});
