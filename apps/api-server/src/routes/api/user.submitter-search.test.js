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
const dbQuery = require('../../middleware/dbQuery');
const userRouter = require('./user');
const { Op } = require('sequelize');

let lastQuery = null;
db.User.findAll = async (query) => {
  lastQuery = query;
  return [
    {
      id: 5,
      name: 'Fatima El Amrani',
      displayName: 'Fatima El Amrani',
      email: 'fatima@example.nl',
      role: 'member',
      postcode: '1234 AB',
      idpUser: { identifier: 9 },
    },
  ];
};

function createApp(user) {
  const app = express();
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: 3, config: {} };
    next();
  });
  app.use(dbQuery);
  app.use('/project/:projectId(\\d+)/user', userRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const member = { role: 'member', id: 7 };
const moderator = { role: 'moderator', id: 8 };
const editor = { role: 'editor', id: 9 };
const admin = { role: 'admin', id: 1 };

describe('submitter search for the resource form', () => {
  beforeEach(() => {
    lastQuery = null;
  });

  it('refuses members', async () => {
    const res = await request(createApp(member)).get(
      '/project/3/user/submitter-search?q=fatima'
    );
    expect(res.status).toBe(403);
    expect(lastQuery).toBe(null);
  });

  it.each([
    ['a moderator', moderator],
    ['an editor', editor],
    ['an admin', admin],
  ])('lets %s search the users of the project', async (label, user) => {
    const res = await request(createApp(user)).get(
      '/project/3/user/submitter-search?q=fatima'
    );
    expect(res.status).toBe(200);
    expect(lastQuery.where.projectId).toBe('3');
    expect(lastQuery.where.role).toEqual({ [Op.not]: 'anonymous' });
    expect(lastQuery.limit).toBe(8);
    expect(Array.isArray(lastQuery.where[Op.and])).toBe(true);
  });

  it('returns only what the field shows', async () => {
    const res = await request(createApp(moderator)).get(
      '/project/3/user/submitter-search?q=fatima'
    );
    expect(res.body).toEqual([
      {
        id: 5,
        name: 'Fatima El Amrani',
        displayName: 'Fatima El Amrani',
        email: 'fatima@example.nl',
      },
    ]);
  });

  it('does not query for less than two characters', async () => {
    const res = await request(createApp(moderator)).get(
      '/project/3/user/submitter-search?q=f'
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
    expect(lastQuery).toBe(null);
  });
});
