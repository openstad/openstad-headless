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
const commentRouter = require('./comment');

const PROJECT_ID = 1;
const member = { role: 'member', id: 10 };
const anonymous = { role: 'anonymous', id: null };

// Parent comment 50 lives under resource 6 (e.g. in another project), while
// the request targets resource 5.
const foreignParent = db.Comment.build({
  id: 50,
  resourceId: 6,
  parentId: null,
});
foreignParent.resource = {
  auth: { canComment: () => true },
  project: { config: {} },
};

let createCalled;
let rows;

db.Resource.scope = () => ({
  findByPk: async (id) => ({
    id,
    projectId: PROJECT_ID,
    auth: { canComment: () => true },
  }),
});

db.Comment.scope = () => ({
  // The unscoped lookup resolves the parent whatever its resource.
  findByPk: async () => foreignParent,
  findOne: async ({ where }) =>
    where.resourceId === foreignParent.resourceId ? foreignParent : null,
  findAndCountAll: async () => ({ rows, count: rows.length }),
});
db.Comment.authorizeData = () => ({
  create: async () => {
    createCalled = true;
    throw new Error('stop');
  },
});

function createApp(user) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: PROJECT_ID, config: {} };
    req.dbQuery = {};
    next();
  });
  app.use(
    '/project/:projectId(\\d+)/resource/:resourceId(\\d+)/comment',
    commentRouter
  );
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

beforeEach(() => {
  createCalled = false;
  rows = [];
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('POST comment parentId', () => {
  const url = `/project/${PROJECT_ID}/resource/5/comment`;

  it.each([true, [1], {}])(
    'rejects non-scalar parentId %j with 400',
    async (parentId) => {
      const res = await request(createApp(member))
        .post(url)
        .send({ description: 'x', parentId });

      expect(res.status).toBe(400);
      expect(createCalled).toBe(false);
    }
  );

  it('refuses a parent that belongs to another resource', async () => {
    const res = await request(createApp(member))
      .post(url)
      .send({ description: 'x', parentId: 50 });

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('You cannot reply to this comment');
    expect(createCalled).toBe(false);
  });
});

describe('GET comment list search', () => {
  const url = `/project/${PROJECT_ID}/resource/5/comment`;

  beforeEach(() => {
    rows = [
      {
        id: 1,
        description: 'hello',
        user: { name: 'Secret Person', displayName: 'anon42' },
      },
    ];
  });

  it('does not match anonymous searches on the hidden author name', async () => {
    const res = await request(createApp(anonymous))
      .get(url)
      .query({ search: { 'user.name': 'secret' } });

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('still matches on the public display name', async () => {
    const res = await request(createApp(anonymous))
      .get(url)
      .query({ search: { 'user.displayName': 'anon' } });

    expect(res.body).toHaveLength(1);
  });
});
