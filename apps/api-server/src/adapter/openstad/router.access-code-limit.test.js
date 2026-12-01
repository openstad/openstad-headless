import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const inlineLoginRoutes = require('./inline-login-routes');

function createApp() {
  vi.spyOn(inlineLoginRoutes, 'completeFields').mockImplementation((req, res) =>
    res.json({ status: 'ok' })
  );
  process.env.MULTI_PROJECT_LOGIN = 'true';
  delete require.cache[require.resolve('./router')];
  const router = require('./router');

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json());
  app.use(router);
  return app;
}

const post = (app, ip, fields) =>
  request(app)
    .post('/project/1/complete-fields')
    .set('X-Forwarded-For', ip)
    .send({ pendingJwt: 'x', fields });

afterEach(() => {
  delete process.env.MULTI_PROJECT_LOGIN;
  vi.restoreAllMocks();
});

describe('complete-fields access code limit', () => {
  it('blocks the 21st access code attempt from one IP', async () => {
    const app = createApp();
    for (let i = 0; i < 20; i++) {
      const res = await post(app, '203.0.113.7', { accessCode: `C${i}` });
      expect(res.status).toBe(200);
    }
    const res = await post(app, '203.0.113.7', { accessCode: 'C20' });
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ status: 'too_many_requests' });
  });

  it('does not count requests without an access code', async () => {
    const app = createApp();
    for (let i = 0; i < 25; i++) {
      const res = await post(app, '203.0.113.8', { name: 'x' });
      expect(res.status).toBe(200);
    }
  });
});
