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
const ctrl = require('./resourceController');

function run(middleware, req) {
  return new Promise((resolve) => middleware(req, {}, resolve));
}

const anonymous = { role: 'anonymous', id: null };

describe('requireAnonymousSubmissionsAllowed', () => {
  beforeEach(() => {
    db.Widget.findOne = vi.fn(async () => null);
  });

  it('lets logged-in users through without a widget lookup', async () => {
    const err = await run(ctrl.requireAnonymousSubmissionsAllowed, {
      user: { id: 5, role: 'member' },
      project: { id: 1 },
      body: {},
    });
    expect(err).toBeUndefined();
    expect(db.Widget.findOne).not.toHaveBeenCalled();
  });

  it('rejects anonymous users without a widgetId', async () => {
    const err = await run(ctrl.requireAnonymousSubmissionsAllowed, {
      user: anonymous,
      project: { id: 1 },
      body: {},
    });
    expect(err.status).toBe(401);
  });

  it('rejects anonymous users when the form requires login', async () => {
    db.Widget.findOne = vi.fn(async () => ({
      config: { info: { allowAnonymousSubmissions: false } },
    }));
    const err = await run(ctrl.requireAnonymousSubmissionsAllowed, {
      user: anonymous,
      project: { id: 1 },
      body: { widgetId: 7 },
    });
    expect(err.status).toBe(401);
  });

  it('rejects anonymous users when the widget is not a resource form of this project', async () => {
    const err = await run(ctrl.requireAnonymousSubmissionsAllowed, {
      user: anonymous,
      project: { id: 1 },
      body: { widgetId: 7 },
    });
    expect(err.status).toBe(401);
    expect(db.Widget.findOne).toHaveBeenCalledWith({
      where: { id: 7, projectId: 1, type: 'resourceform' },
    });
  });

  it('allows anonymous users when the form allows anonymous submissions', async () => {
    db.Widget.findOne = vi.fn(async () => ({
      config: { info: { allowAnonymousSubmissions: true } },
    }));
    const err = await run(ctrl.requireAnonymousSubmissionsAllowed, {
      user: anonymous,
      project: { id: 1 },
      body: { widgetId: 7 },
    });
    expect(err).toBeUndefined();
  });
});
