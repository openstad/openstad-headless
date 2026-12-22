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
let router;

beforeAll(() => {
  process.env.RATE_LIMIT = '2';
  delete require.cache[require.resolve('./router')];
  router = require('./router');
});

afterAll(() => {
  delete process.env.RATE_LIMIT;
  delete require.cache[require.resolve('./router')];
});

function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use((req, res, next) => {
    req.project = {
      id: 4,
      url: 'https://site.example.com',
      config: { allowedDomains: ['site.example.com'] },
    };
    req.authConfig = { provider: 'openstad' };
    next();
  });
  app.use(router);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const hit = (app, url, ip) => request(app).get(url).set('X-Forwarded-For', ip);

describe('login route rate limits', () => {
  it.each([
    [
      '/project/4/digest-login?returnTo=https%3A%2F%2Fsite.example.com%2F',
      '203.0.113.20',
    ],
    ['/project/4/login', '203.0.113.21'],
  ])('answers 429 once one IP passes the limit on %s', async (url, ip) => {
    const app = createApp();
    for (let i = 0; i < 2; i++) {
      expect((await hit(app, url, ip)).status).not.toBe(429);
    }
    expect((await hit(app, url, ip)).status).toBe(429);
  });
});
