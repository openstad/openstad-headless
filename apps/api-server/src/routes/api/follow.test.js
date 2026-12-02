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
const followRouter = require('./follow');

let rows = [];
let nextId = 1;
const matches = (row, where) =>
  Object.entries(where).every(([key, value]) =>
    Array.isArray(value) ? value.includes(row[key]) : row[key] === value
  );
const asInstance = (row) => ({
  ...row,
  destroy: async () => {
    rows = rows.filter((r) => r.id !== row.id);
  },
});

db.Follow.findAll = async ({ where }) =>
  rows.filter((row) => matches(row, where)).map(asInstance);
db.Follow.findOne = async ({ where }) => {
  const row = rows.find((r) => matches(r, where));
  return row ? asInstance(row) : null;
};
db.Follow.findOrCreate = async ({ where }) => {
  const existing = rows.find((r) => matches(r, where));
  if (existing) return [asInstance(existing), false];
  const row = { id: nextId++, createdAt: new Date(), ...where };
  rows.push(row);
  return [asInstance(row), true];
};

const resources = [
  {
    id: 10,
    projectId: 1,
    userId: 99,
    title: 'Bankje',
    publishDate: new Date(),
    isSpam: false,
    viewableByRole: 'all',
  },
  {
    id: 11,
    projectId: 1,
    userId: 99,
    title: 'Concept',
    publishDate: null,
    isSpam: false,
    viewableByRole: 'all',
  },
  {
    id: 12,
    projectId: 1,
    userId: 3,
    title: 'Mijn concept',
    publishDate: null,
    isSpam: false,
    viewableByRole: 'all',
  },
  {
    id: 20,
    projectId: 2,
    userId: 99,
    title: 'Ander project',
    publishDate: new Date(),
    isSpam: false,
    viewableByRole: 'all',
  },
];
const tags = [
  { id: 5, projectId: 1, name: 'groen', label: 'Groen', type: 'theme' },
  { id: 6, projectId: 2, name: 'elders', type: 'theme' },
];
db.Resource.unscoped = () => ({
  findOne: async ({ where }) =>
    resources.find((r) => matches(r, where)) || null,
  findAll: async ({ where }) => resources.filter((r) => matches(r, where)),
});
db.Tag.unscoped = () => ({
  findOne: async ({ where }) => tags.find((t) => matches(t, where)) || null,
  findAll: async ({ where }) => tags.filter((t) => matches(t, where)),
});
db.Project.findByPk = async (id) =>
  Number(id) === 1 ? { id: 1, name: 'Wijkbudget' } : null;

function createApp(user) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    next();
  });
  app.use('/project/:projectId(\\d+)/follow', followRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const member = { id: 3, role: 'member', projectId: 1 };
const other = { id: 4, role: 'member', projectId: 1 };

beforeEach(() => {
  rows = [];
  nextId = 1;
});

describe('follow routes', () => {
  it('refuses visitors, anonymous users and users of another project', async () => {
    for (const user of [
      { id: null, role: 'anonymous' },
      { id: 8, role: 'anonymous', projectId: 1 },
      { id: 9, role: 'member', projectId: 2 },
    ]) {
      const res = await request(createApp(user)).get('/project/1/follow');
      expect(res.status).toBe(401);
    }
  });

  it('follows a project, a published resource and a tag', async () => {
    const app = createApp(member);
    const project = await request(app)
      .post('/project/1/follow')
      .send({ targetType: 'project', targetId: 1 });
    expect(project.status).toBe(201);
    expect(project.body.target).toEqual({ id: 1, name: 'Wijkbudget' });

    const resource = await request(app)
      .post('/project/1/follow')
      .send({ targetType: 'resource', targetId: '10' });
    expect(resource.status).toBe(201);
    expect(resource.body.target.title).toBe('Bankje');

    const tag = await request(app)
      .post('/project/1/follow')
      .send({ targetType: 'tag', targetId: 5 });
    expect(tag.status).toBe(201);
    expect(tag.body.target.name).toBe('Groen');

    expect(rows.map((r) => [r.userId, r.projectId, r.targetType])).toEqual([
      [3, 1, 'project'],
      [3, 1, 'resource'],
      [3, 1, 'tag'],
    ]);
  });

  it('following twice keeps one row', async () => {
    const app = createApp(member);
    await request(app)
      .post('/project/1/follow')
      .send({ targetType: 'resource', targetId: 10 });
    const again = await request(app)
      .post('/project/1/follow')
      .send({ targetType: 'resource', targetId: 10 });
    expect(again.status).toBe(200);
    expect(rows).toHaveLength(1);
  });

  it('rejects unknown types, other projects and hidden resources', async () => {
    const app = createApp(member);
    const cases = [
      [{ targetType: 'user', targetId: 1 }, 400],
      [{ targetType: 'resource', targetId: 'x' }, 400],
      [{ targetType: 'project', targetId: 2 }, 404],
      [{ targetType: 'resource', targetId: 20 }, 404],
      [{ targetType: 'resource', targetId: 11 }, 404],
      [{ targetType: 'tag', targetId: 6 }, 404],
    ];
    for (const [body, status] of cases) {
      const res = await request(app).post('/project/1/follow').send(body);
      expect(res.status, JSON.stringify(body)).toBe(status);
    }
    expect(rows).toHaveLength(0);
  });

  it('lets you follow your own concept', async () => {
    const res = await request(createApp(member))
      .post('/project/1/follow')
      .send({ targetType: 'resource', targetId: 12 });
    expect(res.status).toBe(201);
  });

  it('lists only your own follows, with a filter for one target', async () => {
    rows = [
      { id: 1, projectId: 1, userId: 3, targetType: 'resource', targetId: 10 },
      { id: 2, projectId: 1, userId: 3, targetType: 'tag', targetId: 5 },
      { id: 3, projectId: 1, userId: 4, targetType: 'resource', targetId: 10 },
      { id: 4, projectId: 1, userId: 3, targetType: 'resource', targetId: 11 },
    ];
    const app = createApp(member);
    const all = await request(app).get('/project/1/follow');
    expect(all.status).toBe(200);
    // resource 11 is no longer visible and is left out
    expect(all.body.map((f) => f.id).sort()).toEqual([1, 2]);

    const one = await request(app).get(
      '/project/1/follow?targetType=resource&targetId=10'
    );
    expect(one.body.map((f) => f.id)).toEqual([1]);
  });

  it('unfollows only your own rows', async () => {
    rows = [
      { id: 1, projectId: 1, userId: 3, targetType: 'resource', targetId: 10 },
      { id: 2, projectId: 1, userId: 4, targetType: 'resource', targetId: 10 },
    ];
    const notMine = await request(createApp(member)).delete(
      '/project/1/follow/2'
    );
    expect(notMine.status).toBe(404);
    const mine = await request(createApp(member)).delete('/project/1/follow/1');
    expect(mine.status).toBe(200);
    expect(rows.map((r) => r.id)).toEqual([2]);
    await request(createApp(other)).delete('/project/1/follow/2');
    expect(rows).toHaveLength(0);
  });
});
