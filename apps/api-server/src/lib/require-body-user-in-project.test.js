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
const db = require('../db');
const requireBodyUserInProject = require('./require-body-user-in-project');

let count;
db.User.unscoped = () => ({ count });

const run = async (body, user = { id: 10 }) => {
  const next = vi.fn();
  await requireBodyUserInProject(
    { body, user, params: { projectId: '1' } },
    {},
    next
  );
  return next.mock.calls[0][0];
};

describe('requireBodyUserInProject', () => {
  beforeEach(() => {
    count = vi.fn(async () => 0);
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
});
