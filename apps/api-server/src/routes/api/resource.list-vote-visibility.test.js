import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../../db');
const resourceRouter = require('./resource');

let lastScopes = null;
let lastQuery = null;

db.Resource.scope = (...scopes) => {
  lastScopes = scopes;
  return {
    findAndCountAll: async (query) => {
      lastQuery = query;
      return { rows: [], count: 0 };
    },
    findAll: async () => [],
  };
};

function createApp(user, isViewable, order) {
  const app = express();
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: 1, config: { votes: { isViewable } } };
    req.dbQuery = order ? { order } : {};
    next();
  });
  app.use('/project/:projectId(\\d+)/resource', resourceRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const anonymous = { role: 'anonymous' };
const names = () =>
  lastScopes.map((s) => (typeof s === 'string' ? s : s.method[0]));

beforeEach(() => {
  lastScopes = null;
  lastQuery = null;
});

describe('vote counts on cross-project lists', () => {
  it('skips vote counts for foreign projects even when the url project shows votes', async () => {
    const res = await request(createApp(anonymous, true)).get(
      '/project/1/resource?projectIds=1&projectIds=2&includeVoteCount=1'
    );
    expect(res.status).toBe(200);
    expect(names()).not.toContain('includeVoteCount');
  });

  it('keeps vote counts when projectIds is the url project', async () => {
    await request(createApp(anonymous, true)).get(
      '/project/1/resource?projectIds=1&includeVoteCount=1'
    );
    expect(names()).toContain('includeVoteCount');
  });
});

describe('sorting by hidden vote data', () => {
  const order = [
    ['score', 'DESC'],
    ['yes', 'ASC'],
    ['title', 'ASC'],
  ];

  it('drops score/yes/no order entries when votes are hidden', async () => {
    await request(createApp(anonymous, false, order)).get(
      '/project/1/resource'
    );
    expect(lastQuery.order).toEqual([['title', 'ASC']]);
  });

  it('keeps the order when votes are viewable', async () => {
    await request(createApp(anonymous, true, order)).get('/project/1/resource');
    expect(lastQuery.order).toHaveLength(3);
  });
});
