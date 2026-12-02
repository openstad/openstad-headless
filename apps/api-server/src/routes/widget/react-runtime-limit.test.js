import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
let widgetRouter;

beforeAll(() => {
  process.env.RATE_LIMIT = '2';
  delete require.cache[require.resolve('./index')];
  widgetRouter = require('./index');
});

afterAll(() => {
  delete process.env.RATE_LIMIT;
  delete require.cache[require.resolve('./index')];
});

describe('react runtime rate limit', () => {
  it('answers 429 once one IP passes the limit', async () => {
    const app = express();
    app.set('trust proxy', true);
    app.use('/widget', widgetRouter);
    const hit = () =>
      request(app)
        .get('/widget/react-runtime.js')
        .set('X-Forwarded-For', '203.0.113.30');

    for (let i = 0; i < 2; i++) {
      expect((await hit()).status).not.toBe(429);
    }
    expect((await hit()).status).toBe(429);
  });
});
