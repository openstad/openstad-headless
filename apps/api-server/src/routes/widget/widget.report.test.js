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

let blockCount;
let loadCount;
let destroyed;
let created;

db.Widget.findOne = async () => ({ id: 5, project: { id: 1 } });
db.DomainBlock.findOne = async () => null;
db.DomainBlock.count = async () => blockCount;
db.DomainBlock.findAll = async ({ limit }) =>
  Array.from({ length: limit }, (_, i) => ({ id: i + 1 }));
db.DomainBlock.destroy = async (opts) => {
  destroyed.push(opts);
};
db.DomainBlock.create = async (row) => {
  created.push(row);
};
db.WidgetLoad.findOne = async () => null;
db.WidgetLoad.count = async () => loadCount;
db.WidgetLoad.findAll = async ({ limit }) =>
  Array.from({ length: limit }, (_, i) => ({ id: i + 1 }));
db.WidgetLoad.destroy = async (opts) => {
  destroyed.push(opts);
};
db.WidgetLoad.create = async (row) => {
  created.push(row);
};

function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/widget', widgetRouter);
  return app;
}

beforeEach(() => {
  blockCount = 0;
  loadCount = 0;
  created = [];
  destroyed = [];
});

describe('POST /widget/:id/report-block', () => {
  it('rejects an oversized domain', async () => {
    const res = await request(createApp())
      .post('/widget/5/report-block')
      .send({ domain: 'a'.repeat(256) });

    expect(res.status).toBe(400);
    expect(created).toHaveLength(0);
  });

  it('stores a normal domain', async () => {
    const res = await request(createApp())
      .post('/widget/5/report-block')
      .send({ domain: 'ok-block-1.example.com' });

    expect(res.status).toBe(200);
    expect(created).toHaveLength(1);
  });

  it('evicts the oldest rows and still stores the report at the cap', async () => {
    blockCount = 1000;
    const res = await request(createApp())
      .post('/widget/5/report-block')
      .send({ domain: 'ok-block-2.example.com' });

    expect(res.status).toBe(200);
    expect(destroyed).toHaveLength(1);
    expect(destroyed[0].where.id).toHaveLength(1);
    expect(created).toHaveLength(1);
  });

  it('does not remember a cooldown for an unknown widget', async () => {
    const original = db.Widget.findOne;
    db.Widget.findOne = async () => null;
    const first = await request(createApp())
      .post('/widget/6/report-block')
      .send({ domain: 'ok-block-3.example.com' });
    db.Widget.findOne = original;
    const second = await request(createApp())
      .post('/widget/6/report-block')
      .send({ domain: 'ok-block-3.example.com' });

    expect(first.status).toBe(404);
    expect(second.status).toBe(200);
    expect(created).toHaveLength(1);
  });
});

describe('POST /widget/:id/report-load', () => {
  it('rejects an oversized url', async () => {
    const res = await request(createApp())
      .post('/widget/5/report-load')
      .send({ url: 'https://example.com/' + 'a'.repeat(5000) });

    expect(res.status).toBe(400);
    expect(created).toHaveLength(0);
  });

  it('evicts the oldest rows and still stores the report at the cap', async () => {
    loadCount = 10000;
    const res = await request(createApp())
      .post('/widget/5/report-load')
      .send({ url: 'https://example.com/cap' });

    expect(res.status).toBe(200);
    expect(destroyed).toHaveLength(1);
    expect(created).toHaveLength(1);
  });

  it('stores a normal url', async () => {
    const res = await request(createApp())
      .post('/widget/5/report-load')
      .send({ url: 'https://example.com/ok' });

    expect(res.status).toBe(200);
    expect(created).toHaveLength(1);
  });
});

describe('rememberCooldown', () => {
  const { rememberCooldown } = require('../../services/normalize-widget-url');

  it('evicts the oldest key instead of refusing new ones when full', () => {
    const map = new Map();
    rememberCooldown(map, 'a', 2);
    rememberCooldown(map, 'b', 2);
    rememberCooldown(map, 'c', 2);

    expect([...map.keys()]).toEqual(['b', 'c']);
  });
});
