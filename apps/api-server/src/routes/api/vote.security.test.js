import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../../db');
const voteRouter = require('./vote');

const orig = {
  voteScope: db.Vote.scope,
  resourceScope: db.Resource.scope,
  voteFindAll: db.Vote.findAll,
  voteCreate: db.Vote.create,
  voteDestroy: db.Vote.destroy,
  transaction: db.sequelize.transaction,
};

afterEach(() => {
  db.Vote.scope = orig.voteScope;
  db.Resource.scope = orig.resourceScope;
  db.Vote.findAll = orig.voteFindAll;
  db.Vote.create = orig.voteCreate;
  db.Vote.destroy = orig.voteDestroy;
  db.sequelize.transaction = orig.transaction;
});

function makeProject(votes = {}, active = true) {
  return {
    id: 1,
    config: {
      votes: {
        isViewable: true,
        voteType: 'budgeting',
        requiredUserRole: 'member',
        withExisting: 'replace',
        minBudget: 0,
        maxBudget: 100,
        ...votes,
      },
    },
    isVoteActive: () => active,
  };
}

function createApp({ project, user, dbQuery = { where: {} } }) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.project = project;
    req.user = user;
    req.dbQuery = { ...dbQuery };
    next();
  });
  app.use(voteRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const member = { id: 1, role: 'member' };

// db.Resource.scope() returns a model whose findAll resolves to `resources`
function setupPost(resources, existing = []) {
  db.Vote.scope = vi.fn().mockReturnValue({
    findAll: vi
      .fn()
      .mockResolvedValue(existing.map((e) => ({ toJSON: () => e }))),
  });
  db.Resource.scope = vi.fn().mockReturnValue({
    findAll: vi.fn().mockResolvedValue(resources),
  });
  db.Vote.findAll = vi.fn().mockResolvedValue([]);
  db.Vote.create = vi.fn().mockResolvedValue({});
  db.Vote.destroy = vi.fn().mockResolvedValue(1);
  db.sequelize.transaction = vi.fn().mockImplementation(async (fn) => fn({}));
}

describe('vote list: ?sort= cannot use moderator-only columns (4.14)', () => {
  function setupList() {
    const findAndCountAll = vi.fn().mockResolvedValue({ rows: [], count: 0 });
    db.Vote.scope = vi.fn().mockReturnValue({ findAndCountAll });
    return findAndCountAll;
  }

  it('drops userId ordering for a non-admin', async () => {
    const spy = setupList();
    const app = createApp({
      project: makeProject(),
      user: member,
      dbQuery: { where: {}, order: [['userId', 'ASC']] },
    });
    await request(app).get('/');
    expect(spy.mock.calls[0][0].order).not.toContainEqual(['userId', 'ASC']);
  });

  it('keeps public sort columns for a non-admin', async () => {
    const spy = setupList();
    const app = createApp({
      project: makeProject(),
      user: member,
      dbQuery: { where: {}, order: [['createdAt', 'DESC']] },
    });
    await request(app).get('/');
    expect(spy.mock.calls[0][0].order).toEqual([['createdAt', 'DESC']]);
  });

  it('allows userId ordering for an admin', async () => {
    const spy = setupList();
    const app = createApp({
      project: makeProject(),
      user: { id: 9, role: 'admin' },
      dbQuery: { where: {}, order: [['userId', 'ASC']] },
    });
    await request(app).get('/');
    expect(spy.mock.calls[0][0].order).toEqual([['userId', 'ASC']]);
  });
});

describe('DELETE after voting closed (4.35)', () => {
  function setupDelete() {
    const destroy = vi.fn().mockResolvedValue();
    db.Vote.scope = vi.fn().mockReturnValue({
      findOne: vi.fn().mockResolvedValue({ can: () => true, destroy }),
    });
    return destroy;
  }

  it('refuses a member deleting their vote when voting is closed', async () => {
    const destroy = setupDelete();
    const app = createApp({ project: makeProject({}, false), user: member });
    const res = await request(app).delete('/5');
    expect(res.status).toBe(403);
    expect(destroy).not.toHaveBeenCalled();
  });

  it('allows a member to delete while voting is open', async () => {
    const destroy = setupDelete();
    const app = createApp({ project: makeProject({}, true), user: member });
    const res = await request(app).delete('/5');
    expect(res.status).toBe(200);
    expect(destroy).toHaveBeenCalled();
  });
});

describe('POST / budgeting guards (4.34, 4.37, 4.38)', () => {
  it('rejects a negative-budget resource in a vote (4.34)', async () => {
    setupPost([
      { id: 1, statuses: [], budget: -150 },
      { id: 2, statuses: [], budget: 100 },
      { id: 3, statuses: [], budget: 100 },
    ]);
    const app = createApp({ project: makeProject(), user: member });
    const res = await request(app)
      .post('/')
      .send([{ resourceId: 1 }, { resourceId: 2 }, { resourceId: 3 }]);
    expect(res.status).toBe(400);
    expect(db.Vote.create).not.toHaveBeenCalled();
  });

  it('looks resources up through the onlyVisible scope (4.37)', async () => {
    setupPost([{ id: 1, statuses: [], budget: 50 }]);
    const app = createApp({ project: makeProject(), user: member });
    await request(app)
      .post('/')
      .send([{ resourceId: 1 }]);
    // 'defaultScope' keeps the statuses include needed for the canLike check
    expect(db.Resource.scope).toHaveBeenCalledWith('defaultScope', {
      method: ['onlyVisible', 1, 'member'],
    });
  });

  it('still rejects a resource with a canLike:false status (4.37)', async () => {
    setupPost([
      {
        id: 1,
        statuses: [{ extraFunctionality: { canLike: false } }],
        budget: 50,
      },
    ]);
    const app = createApp({ project: makeProject(), user: member });
    const res = await request(app)
      .post('/')
      .send([{ resourceId: 1 }]);
    expect(res.status).toBe(403);
    expect(db.Vote.create).not.toHaveBeenCalled();
  });

  it('refuses a vote on a resource the voter cannot see (4.37)', async () => {
    // onlyVisible filters the hidden resource out, so the length check fails
    setupPost([]);
    const app = createApp({ project: makeProject(), user: member });
    const res = await request(app)
      .post('/')
      .send([{ resourceId: 66 }]);
    expect(res.status).toBe(400);
    expect(db.Vote.create).not.toHaveBeenCalled();
  });

  it('refuses a second budgeting vote without replaceAll when withExisting=error (4.38)', async () => {
    setupPost(
      [{ id: 2, statuses: [], budget: 50 }],
      [{ id: 31, resourceId: 1 }]
    );
    const app = createApp({
      project: makeProject({ withExisting: 'error' }),
      user: member,
    });
    const res = await request(app)
      .post('/')
      .send([{ resourceId: 2 }]);
    expect(res.status).toBe(403);
    expect(db.Vote.destroy).not.toHaveBeenCalled();
    expect(db.Vote.create).not.toHaveBeenCalled();
  });
});

describe('POST / count limits in toggle mode (4.38)', () => {
  const countProject = (extra = {}) =>
    makeProject({
      voteType: 'count',
      withExisting: 'error',
      minResources: 2,
      maxResources: 2,
      ...extra,
    });
  const res = (id) => ({ id, statuses: [] });

  it('allows adding a vote on a new resource below the maximum', async () => {
    setupPost([res(2)], [{ id: 31, resourceId: 1 }]);
    const app = createApp({ project: countProject(), user: member });
    const r = await request(app).post('/').send({ resourceId: 2 });
    expect(r.status).toBe(200);
    expect(db.Vote.create).toHaveBeenCalledTimes(1);
  });

  it('allows the first vote although minResources is higher', async () => {
    setupPost([res(1)]);
    const app = createApp({ project: countProject(), user: member });
    const r = await request(app).post('/').send({ resourceId: 1 });
    expect(r.status).toBe(200);
  });

  it('rejects adding a vote above the maximum', async () => {
    setupPost(
      [res(3)],
      [
        { id: 31, resourceId: 1 },
        { id: 32, resourceId: 2 },
      ]
    );
    const app = createApp({ project: countProject(), user: member });
    const r = await request(app).post('/').send({ resourceId: 3 });
    expect(r.status).toBe(403);
    expect(db.Vote.create).not.toHaveBeenCalled();
    expect(db.Vote.destroy).not.toHaveBeenCalled();
  });

  it('does not evict older votes when withExisting=replace', async () => {
    setupPost(
      [res(3)],
      [
        { id: 31, resourceId: 1 },
        { id: 32, resourceId: 2 },
      ]
    );
    const app = createApp({
      project: countProject({ withExisting: 'replace' }),
      user: member,
    });
    const r = await request(app).post('/').send({ resourceId: 3 });
    expect(r.status).toBe(403);
    expect(db.Vote.destroy).not.toHaveBeenCalled();
  });

  it('keeps toggle-off via POST working in error mode', async () => {
    setupPost([res(1)], [{ id: 31, resourceId: 1, opinion: 'selected' }]);
    const app = createApp({ project: countProject(), user: member });
    const r = await request(app)
      .post('/')
      .send({ resourceId: 1, opinion: 'selected' });
    expect(r.status).toBe(200);
    expect(db.Vote.destroy).toHaveBeenCalledTimes(1);
    expect(db.Vote.create).not.toHaveBeenCalled();
  });

  it('keeps replaceAll behaviour unchanged (min/max on the submitted set)', async () => {
    setupPost([res(1)]);
    const app = createApp({
      project: countProject({ withExisting: 'replace' }),
      user: member,
    });
    const r = await request(app)
      .post('/?replaceAll=true')
      .send([{ resourceId: 1 }]);
    expect(r.status).toBe(400);
  });

  it('keeps budgeting unchanged', async () => {
    setupPost([{ id: 1, statuses: [], budget: 50 }]);
    const app = createApp({ project: makeProject(), user: member });
    const r = await request(app)
      .post('/')
      .send([{ resourceId: 1 }]);
    expect(r.status).toBe(200);
  });
});
