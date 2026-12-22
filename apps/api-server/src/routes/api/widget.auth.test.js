import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

// The router is plain CommonJS and pulls in db + config at require time, so
// point node-config at the api-server config dir before importing anything.
process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../../db');
const widgetRouter = require('./widget');

const PROJECT_ID = 1;
let updated = null;

// A real built instance, so can() runs through the real authorization mixin.
function targetWidget(type = 'resourceoverview') {
  const widget = db.Widget.build({
    id: 6,
    projectId: PROJECT_ID,
    type,
    description: 'Origineel',
    config: { rawInput: '<p>ok</p>' },
  });
  widget.update = async (values) => {
    // Run the model's save hooks like a real update, without touching a database.
    widget.set(values);
    await db.Widget.runHooks('beforeSave', widget, {});
    updated = { ...values, config: widget.config };
    return { ...widget.dataValues, ...values };
  };
  widget.destroy = async () => {};
  return widget;
}

let widgetType = 'resourceoverview';

db.Widget.scope = () => ({
  // The collection route runs a list query before reaching the POST handler.
  findAndCountAll: async () => ({ rows: [], count: 0 }),
  findOne: async (query) =>
    // Mirror the real scoping: an id from another project must not resolve.
    Number(query.where.projectId) === PROJECT_ID
      ? targetWidget(widgetType)
      : null,
});

db.sequelize.transaction = async (fn) => fn({});
db.WidgetVersion.findOne = async () => null;
db.WidgetVersion.create = async (values) => values;
db.WidgetVersion.findAll = async () => [];

function createApp(user) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: PROJECT_ID, config: {} };
    req.dbQuery = {};
    next();
  });
  app.use('/project/:projectId(\\d+)/widgets', widgetRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const anonymous = { role: 'anonymous', id: null };
const editor = { role: 'editor', id: 10 };
const admin = { role: 'admin', id: 11 };

describe('PUT /project/:projectId/widgets/:id', () => {
  beforeEach(() => {
    updated = null;
    widgetType = 'resourceoverview';
  });

  it('refuses an unauthenticated update', async () => {
    const res = await request(createApp(anonymous))
      .put(`/project/${PROJECT_ID}/widgets/6`)
      .send({ description: 'POC' });

    expect(res.status).toBe(403);
    expect(updated).toBeNull();
  });

  it('refuses an editor from another project', async () => {
    const res = await request(createApp(editor))
      .put('/project/2/widgets/6')
      .send({ description: 'POC' });

    expect(res.status).toBe(404);
    expect(updated).toBeNull();
  });

  it('allows an editor of the owning project', async () => {
    const res = await request(createApp(editor))
      .put(`/project/${PROJECT_ID}/widgets/6`)
      .send({ description: 'Nieuw' });

    expect(res.status).toBe(200);
    expect(updated.description).toBe('Nieuw');
  });

  it('sanitizes incoming rawInput instead of the stored value', async () => {
    await request(createApp(editor))
      .put(`/project/${PROJECT_ID}/widgets/6`)
      .send({ config: { rawInput: '<script>alert(1)</script><p>hoi</p>' } });

    expect(updated.config.rawInput).not.toContain('<script>');
    expect(updated.config.rawInput).toContain('hoi');
  });

  it('keeps id and style in rawInput', async () => {
    await request(createApp(editor))
      .put(`/project/${PROJECT_ID}/widgets/6`)
      .send({
        config: { rawInput: '<div id="x" style="color:red">hoi</div>' },
      });

    expect(updated.config.rawInput).toContain('id="x"');
    expect(updated.config.rawInput).toContain('style="color:red"');
  });

  it('keeps a YouTube iframe in rawInput', async () => {
    const iframe =
      '<iframe src="https://www.youtube.com/embed/zB8YffmXkmQ" title="Video"></iframe>';

    await request(createApp(editor))
      .put(`/project/${PROJECT_ID}/widgets/6`)
      .send({ config: { rawInput: iframe } });

    expect(updated.config.rawInput).toContain(iframe);
  });

  it('removes an iframe from another domain in rawInput', async () => {
    await request(createApp(editor))
      .put(`/project/${PROJECT_ID}/widgets/6`)
      .send({
        config: {
          rawInput: '<iframe src="https://evil.com/x"></iframe><p>hoi</p>',
        },
      });

    expect(updated.config.rawInput).not.toContain('<iframe');
    expect(updated.config.rawInput).toContain('<p>hoi</p>');
  });
});

describe('DELETE /project/:projectId/widgets/:id', () => {
  it('refuses an unauthenticated delete', async () => {
    const res = await request(createApp(anonymous)).delete(
      `/project/${PROJECT_ID}/widgets/6`
    );

    expect(res.status).toBe(403);
  });

  it('refuses an editor, as the admin panel shows delete only to admins', async () => {
    const res = await request(createApp(editor)).delete(
      `/project/${PROJECT_ID}/widgets/6`
    );

    expect(res.status).toBe(403);
  });

  it('lets an admin delete', async () => {
    const res = await request(createApp(admin)).delete(
      `/project/${PROJECT_ID}/widgets/6`
    );

    expect(res.status).toBe(200);
  });
});

describe('POST /project/:projectId/widgets', () => {
  it('refuses an unauthenticated create', async () => {
    const res = await request(createApp(anonymous))
      .post(`/project/${PROJECT_ID}/widgets`)
      .send({ type: 'resourceoverview', description: 'POC' });

    expect(res.status).not.toBe(200);
    expect(res.body.error).toMatch(/cannot create/i);
  });
});
