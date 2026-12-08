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

let created = null;
db.Tag.authorizeData = () => ({
  create: async (data) => {
    created = data;
    return { toJSON: () => data };
  },
});

function createApp(user) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    next();
  });
  app.use('/project/:projectId(\\d+)/tag', require('./tag'));
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const editor = { role: 'editor', id: 8 };
const superuser = { role: 'superuser', id: 1 };

describe('global tags (project 0)', () => {
  beforeEach(() => {
    created = null;
  });

  it('refuses an editor creating, updating or deleting a global tag', async () => {
    const app = createApp(editor);
    const responses = await Promise.all([
      request(app).post('/project/0/tag').send({ name: 'x' }),
      request(app).put('/project/0/tag/1').send({ name: 'x' }),
      request(app).delete('/project/0/tag/1'),
    ]);

    for (const res of responses) expect(res.status).toBe(403);
    expect(created).toBeNull();
  });

  it('lets an admin create a global tag', async () => {
    const res = await request(createApp(superuser))
      .post('/project/0/tag')
      .send({ name: 'x' });

    expect(res.status).toBe(200);
    expect(created).toMatchObject({ name: 'x' });
  });

  it('still lets an editor create a tag in a project', async () => {
    const res = await request(createApp(editor))
      .post('/project/5/tag')
      .send({ name: 'x' });

    expect(res.status).toBe(200);
    expect(created).toMatchObject({ name: 'x' });
  });
});
