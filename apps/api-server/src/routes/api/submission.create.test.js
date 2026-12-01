import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

// The router pulls in db + config at require time.
process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

// Load through CommonJS so the router and this test share one module cache.
const require = createRequire(import.meta.url);
const db = require('../../db');
const submissionRouter = require('./submission');

let widgetLookups;
let createdData;
let existingWidgets;
let createError;

db.Widget.findOne = async ({ where }) => {
  widgetLookups.push(where);
  return (
    existingWidgets.find(
      (w) => w.id === where.id && w.projectId === Number(where.projectId)
    ) || null
  );
};

db.Submission.authorizeData = () => ({
  create: async (data) => {
    if (createError) throw createError;
    createdData = data;
    return { id: 'abc', toJSON: () => ({ id: 'abc', ...data }) };
  },
});

function createApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { role: 'anonymous', id: null };
    req.project = { id: 1, config: {} };
    next();
  });
  app.use('/project/:projectId(\\d+)/submission', submissionRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const post = (body) =>
  request(createApp()).post('/project/1/submission').send(body);

describe('submission create validates widgetId', () => {
  beforeEach(() => {
    widgetLookups = [];
    createdData = null;
    existingWidgets = [
      { id: 5, projectId: 1 },
      { id: 9, projectId: 2 },
    ];
    createError = null;
  });

  it('rejects a widgetId that does not exist', async () => {
    const res = await post({ widgetId: 999999, submittedData: {} });
    expect(res.status).toBe(400);
    expect(createdData).toBeNull();
  });

  it('rejects a widgetId from another project', async () => {
    const res = await post({ widgetId: 9, submittedData: {} });
    expect(res.status).toBe(400);
    expect(createdData).toBeNull();
  });

  it.each([['abc'], [-1], [1.5], ['5; drop'], [{}]])(
    'rejects malformed widgetId %j without a lookup',
    async (widgetId) => {
      const res = await post({ widgetId, submittedData: {} });
      expect(res.status).toBe(400);
      expect(widgetLookups).toHaveLength(0);
      expect(createdData).toBeNull();
    }
  );

  it('creates a submission for a widget of this project', async () => {
    const res = await post({ widgetId: '5', submittedData: { a: 1 } });
    expect(res.status).toBe(200);
    expect(widgetLookups).toEqual([{ id: 5, projectId: '1' }]);
    expect(createdData.widgetId).toBe(5);
  });

  it('creates a submission without a widgetId', async () => {
    const res = await post({ submittedData: { a: 1 } });
    expect(res.status).toBe(200);
    expect(widgetLookups).toHaveLength(0);
    expect(createdData.widgetId).toBeNull();
  });

  it('forwards database errors to the error handler', async () => {
    createError = new Error('insert failed');
    const res = await post({ widgetId: 5, submittedData: {} });
    expect(res.status).toBe(500);
  });
});
