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
const widgetRouter = require('./widget');

let created;

db.Widget.scope = () => ({
  findAndCountAll: async () => ({ rows: [], count: 0 }),
});
db.Project.scope = () => ({ findOne: async () => ({ id: 1 }) });
// Mimic the notNull constraint that crashed the process.
db.Widget.create = async (values) => {
  if (values.description == null) throw new Error('notNull Violation');
  created = values;
  return values;
};

function createApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { role: 'editor', id: 10 };
    req.project = { id: 1, config: {} };
    req.dbQuery = {};
    next();
  });
  app.use('/project/:projectId(\\d+)/widgets', widgetRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const post = (body) =>
  request(createApp()).post('/project/1/widgets').send(body);

describe('POST /project/:projectId/widgets', () => {
  beforeEach(() => {
    created = null;
  });

  it('creates a widget with a valid description', async () => {
    const res = await post({ type: 'resourceoverview', description: 'Mijn' });

    expect(res.status).toBe(200);
    expect(created.description).toBe('Mijn');
  });

  it.each([
    ['missing', undefined],
    ['too long', 'a'.repeat(256)],
    ['an object', { a: 1 }],
  ])('rejects a description that is %s', async (name, description) => {
    const res = await post({ type: 'resourceoverview', description });

    expect(res.status).toBe(400);
    expect(created).toBeNull();
  });

  it('turns a failing create into an error response', async () => {
    const original = db.Widget.create;
    db.Widget.create = async () => {
      throw new Error('boom');
    };
    try {
      const res = await post({ type: 'resourceoverview', description: 'x' });
      expect(res.status).toBe(500);
    } finally {
      db.Widget.create = original;
    }
  });
});
