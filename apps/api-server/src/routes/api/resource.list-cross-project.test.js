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

const editor = { role: 'editor', id: 7 };

// One row per project, both hidden from anonymous viewers.
const buildRows = () => [
  db.Resource.build({
    id: 1,
    projectId: 1,
    title: 'own',
    viewableByRole: 'moderator',
  }),
  db.Resource.build({
    id: 2,
    projectId: 2,
    title: 'foreign',
    viewableByRole: 'moderator',
  }),
];

let lastScopes = null;

db.Resource.scope = (...scopes) => {
  lastScopes = scopes;
  return {
    findAndCountAll: async () => {
      const rows = buildRows();
      return { rows, count: rows.length };
    },
    findAll: async () => buildRows(),
  };
};

function createApp(user) {
  const app = express();
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: 1, config: { votes: { isViewable: false } } };
    req.dbQuery = {};
    next();
  });
  app.use('/project/:projectId(\\d+)/resource', resourceRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const names = () =>
  lastScopes.map((s) => (typeof s === 'string' ? s : s.method[0]));
const visibility = () =>
  lastScopes.find((s) => s?.method?.[0] === 'onlyVisible').method;
const roleDependent = [
  'includeUser',
  'includeComments',
  'includePoll',
  'includeVoteCount',
];
const includes =
  'includeUser=1&includeComments=1&includePoll=1&includeVoteCount=1';
const titles = (body) =>
  (Array.isArray(body) ? body : body.records).map((r) => r?.title);

describe.each(['/project/1/resource', '/project/1/resource/markers'])(
  'cross-project scope on %s',
  (url) => {
    beforeEach(() => {
      lastScopes = null;
    });

    it('uses anonymous visibility and role-independent includes for another project', async () => {
      const res = await request(createApp(editor)).get(
        `${url}?projectIds=1&projectIds=2&${includes}`
      );
      expect(res.status).toBe(200);
      expect(visibility()).toEqual(['onlyVisible', null, 'anonymous']);
      for (const name of roleDependent) expect(names()).not.toContain(name);
    });

    it('serializes rows of another project as an anonymous viewer', async () => {
      const res = await request(createApp(editor)).get(
        `${url}?projectIds=1&projectIds=2`
      );
      expect(res.status).toBe(200);
      expect(titles(res.body)).toEqual(['own', undefined]);
    });

    it('keeps the caller role when projectIds is the url project', async () => {
      const res = await request(createApp(editor)).get(
        `${url}?projectIds=1&${includes}`
      );
      expect(res.status).toBe(200);
      expect(visibility()).toEqual(['onlyVisible', 7, 'editor']);
      for (const name of roleDependent) expect(names()).toContain(name);
    });
  }
);
