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
const { sequelize } = require('../../db');
const voteStatsRouter = require('./vote');

sequelize.query = async () => [{ counted: 3 }];

function createApp(user, isViewable) {
  const app = express();
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: 1, config: { votes: { isViewable } } };
    next();
  });
  app.use('/project/:projectId/vote', voteStatsRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

describe.each(['total', 'no-of-users'])('GET /vote/%s', (route) => {
  const url = `/project/1/vote/${route}?resourceId=1`;

  it('rejects anonymous callers when votes are hidden', async () => {
    const res = await request(createApp({ role: 'anonymous' }, false)).get(url);
    expect(res.status).toBe(401);
  });

  it('allows anonymous callers when votes are viewable', async () => {
    const res = await request(createApp({ role: 'anonymous' }, true)).get(url);
    expect(res.status).toBe(200);
  });

  it('allows editors when votes are hidden', async () => {
    const res = await request(createApp({ role: 'editor', id: 2 }, false)).get(
      url
    );
    expect(res.status).toBe(200);
  });
});
