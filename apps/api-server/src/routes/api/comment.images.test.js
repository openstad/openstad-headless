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
const commentRouter = require('./comment');

const OWNER_ID = 7;
const IMAGE = { url: 'https://img.test/image/a.jpg', name: 'a.jpg' };

let created = null;
let widgets = {};
let widgetLookups = [];

function createdComment() {
  return db.Comment.build({
    id: 42,
    resourceId: 5,
    userId: OWNER_ID,
    sentiment: 'no sentiment',
    description: 'Mijn nieuwe reactie',
  });
}

db.Comment.create = async (data) => {
  created = data;
  return createdComment();
};
db.Comment.scope = () => ({
  findByPk: async () => createdComment(),
});
db.Resource.scope = () => ({
  findByPk: async () => ({ projectId: 1, auth: { canComment: () => true } }),
});
db.Project.unscoped = () => ({
  findByPk: async () => null,
});
db.Widget.findOne = async ({ where }) => {
  widgetLookups.push(where);
  const widget = widgets[where.id];
  return widget && widget.projectId === where.projectId ? widget : null;
};

function createApp(user) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: 1, config: {} };
    next();
  });
  app.use(
    '/project/:projectId(\\d+)/resource/:resourceId(\\d+)/comment',
    commentRouter
  );
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const owner = { role: 'member', id: OWNER_ID };
const url = '/project/1/resource/5/comment';
const body = { description: 'Mijn nieuwe reactie', sentiment: 'no sentiment' };

describe('POST create comment with an image', () => {
  beforeEach(() => {
    created = null;
    widgetLookups = [];
    widgets = {
      10: { projectId: 1, config: { allowCommentImages: true } },
      11: {
        projectId: 1,
        config: { commentsWidget: { allowCommentImages: true } },
      },
      12: { projectId: 1, config: {} },
      20: { projectId: 2, config: { allowCommentImages: true } },
    };
  });

  it.each([
    ['at the widget root', 10],
    ['in the embedded comments block', 11],
  ])(
    'stores the image when the widget allows images %s',
    async (_, widgetId) => {
      const res = await request(createApp(owner))
        .post(url)
        .send({ ...body, images: [IMAGE], widgetId });

      expect(res.status).toBe(200);
      expect(created.images).toEqual([IMAGE]);
    }
  );

  it('refuses the image when the widget does not allow images', async () => {
    const res = await request(createApp(owner))
      .post(url)
      .send({ ...body, images: [IMAGE], widgetId: 12 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'Afbeeldingen zijn niet toegestaan bij deze reactie'
    );
    expect(created).toBeNull();
  });

  it('refuses the image without a widget', async () => {
    const res = await request(createApp(owner))
      .post(url)
      .send({ ...body, images: [IMAGE] });

    expect(res.status).toBe(400);
    expect(created).toBeNull();
  });

  it('refuses the image when the widget belongs to another project', async () => {
    const res = await request(createApp(owner))
      .post(url)
      .send({ ...body, images: [IMAGE], widgetId: 20 });

    expect(res.status).toBe(400);
    expect(widgetLookups[0]).toEqual({ id: 20, projectId: 1 });
    expect(created).toBeNull();
  });

  it('creates a comment without an image without looking up the widget', async () => {
    const res = await request(createApp(owner))
      .post(url)
      .send({ ...body, images: [] });

    expect(res.status).toBe(200);
    expect(widgetLookups).toEqual([]);
    expect(created).not.toBeNull();
  });
});
