import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const config = require('config');
const db = require('../db');
const requireBodyUserInProject = require('./require-body-user-in-project');

let count;
let findOne;
db.User.unscoped = () => ({ count, findOne });

const run = async (
  body,
  { user = { id: 10, role: 'admin' }, results, projectId = '1' } = {}
) => {
  const next = vi.fn();
  await requireBodyUserInProject(
    { body, user, results, params: { projectId } },
    {},
    next
  );
  return next.mock.calls[0][0];
};

const foreignOwner = {
  projectId: 90,
  idpUser: { identifier: 'abc', provider: 'openstad' },
};

const mockFindOne = ({ owner = null, sameIdentity = null } = {}) =>
  vi.fn(async ({ where }) => (where.id ? owner : sameIdentity));

describe('requireBodyUserInProject', () => {
  beforeEach(() => {
    count = vi.fn(async () => 0);
    findOne = mockFindOne();
  });

  it('passes when no userId is sent', async () => {
    expect(await run({})).toBeUndefined();
    expect(count).not.toHaveBeenCalled();
  });

  it('passes for the caller and for a user of the project', async () => {
    expect(await run({ userId: 10 })).toBeUndefined();
    count = vi.fn(async () => 1);
    expect(await run({ userId: 20 })).toBeUndefined();
    expect(count.mock.calls[0][0].where).toEqual({ id: 20, projectId: '1' });
  });

  it('rejects a user of another project', async () => {
    expect((await run({ userId: 20 })).status).toBe(400);
  });

  it('rejects non-numeric ids', async () => {
    expect((await run({ userId: [1] })).status).toBe(400);
    expect((await run({ userId: 'abc' })).status).toBe(400);
  });

  it('keeps a current owner from the admin project', async () => {
    findOne = mockFindOne({
      owner: { projectId: config.get('admin').projectId, idpUser: null },
    });
    const error = await run(
      { userId: 30 },
      { results: { userId: 30 }, projectId: '114' }
    );
    expect(error).toBeUndefined();
  });

  it('names the account of the same person when the current owner is from another project', async () => {
    findOne = mockFindOne({ owner: foreignOwner, sameIdentity: { id: 77 } });
    const error = await run(
      { userId: '30' },
      { results: { userId: 30 }, projectId: '114' }
    );
    expect(error.status).toBe(400);
    expect(error.message).toContain('ID 30');
    expect(error.message).toContain('ID 77');
    expect(findOne.mock.calls[1][0].where).toEqual({
      idpUser: { identifier: 'abc', provider: 'openstad' },
      projectId: '114',
    });
  });

  it('explains a current owner from another project without an account here', async () => {
    findOne = mockFindOne({ owner: foreignOwner });
    const error = await run(
      { userId: 30 },
      { results: { userId: 30 }, projectId: '114' }
    );
    expect(error.status).toBe(400);
    expect(error.message).toContain('ID 30');
    expect(error.message).not.toContain('Dezelfde persoon');
  });

  it('explains a current owner that no longer exists', async () => {
    const error = await run(
      { userId: 30 },
      { results: { userId: 30 }, projectId: '114' }
    );
    expect(error.status).toBe(400);
    expect(error.message).toContain('bestaat niet meer');
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it('does not look for an account of an anonymous owner', async () => {
    findOne = mockFindOne({
      owner: {
        projectId: 90,
        idpUser: { identifier: 'anonymous', provider: 'anonymous' },
      },
      sameIdentity: { id: 77 },
    });
    const error = await run(
      { userId: 30 },
      { results: { userId: 30 }, projectId: '114' }
    );
    expect(error.status).toBe(400);
    expect(error.message).not.toContain('ID 77');
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it('rejects a new owner from another project without looking up identities', async () => {
    const error = await run(
      { userId: 20 },
      { results: { userId: 30 }, projectId: '114' }
    );
    expect(error.status).toBe(400);
    expect(error.message).toBe(
      'Gebruiker met ID 20 hoort niet bij dit project.'
    );
    expect(findOne).not.toHaveBeenCalled();
  });

  for (const [label, user] of [
    ['an anonymous caller', { role: 'anonymous', id: null }],
    ['a member', { role: 'member', id: 7 }],
  ]) {
    it(`ignores the userId of ${label} without looking it up`, async () => {
      count = vi.fn(async () => 1);
      expect(await run({ userId: 20 }, { user })).toBeUndefined();
      count = vi.fn(async () => 0);
      expect(await run({ userId: 20 }, { user })).toBeUndefined();
      expect(count).not.toHaveBeenCalled();
      expect(findOne).not.toHaveBeenCalled();
    });
  }

  it('still rejects a missing user for a moderator', async () => {
    const error = await run(
      { userId: 20 },
      { user: { id: 8, role: 'moderator' } }
    );
    expect(error.status).toBe(400);
  });
});
