import express from 'express';
import { createRequire } from 'node:module';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const loginCodeService = require('../../services/login-code');
const router = require('./login-code');

const code = `olc1_2_${'C'.repeat(43)}`;

function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    req.project = { id: 2 };
    next();
  });
  app.use(router);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const post = (body) =>
  request(createApp())
    .post('/project/2/login-code')
    .set('Content-Type', 'application/json')
    .send(body);

let consume;
let log;

beforeEach(() => {
  consume = vi.spyOn(loginCodeService, 'consumeLoginCode');
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const loggedLines = () => log.mock.calls.map((call) => call.join(' '));

describe('POST /project/:projectId/login-code', () => {
  it('returns the jwt and expireOnClose for a valid code', async () => {
    consume.mockResolvedValue({
      ok: true,
      jwt: 'session.jwt',
      expireOnClose: true,
    });

    const res = await post({ code });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ jwt: 'session.jwt', expireOnClose: true });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(consume).toHaveBeenCalledWith({ code, project: { id: 2 } });
  });

  it.each(['unknown', 'used', 'expired', 'project_mismatch', 'malformed'])(
    'answers invalid_code without the reason when the code is %s',
    async (reason) => {
      consume.mockResolvedValue({ ok: false, reason });

      const res = await post({ code });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'invalid_code' });
      expect(res.headers['cache-control']).toBe('no-store');
      expect(
        loggedLines().some((line) => line.includes(`reason=${reason}`))
      ).toBe(true);
    }
  );

  it.each([
    ['no body', undefined],
    ['an empty object', {}],
    ['a numeric code', { code: 12345 }],
    ['an array code', { code: [code] }],
    ['an object code', { code: { value: code } }],
    ['a null code', { code: null }],
    ['a session jwt', { code: 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.c2ln' }],
    ['a 10 KB code', { code: `olc1_2_${'A'.repeat(10 * 1024)}` }],
    ['a code for another project', { code: `olc1_3_${'C'.repeat(43)}` }],
    ['a top level array', [code]],
  ])(
    'answers invalid_request for %s without looking it up',
    async (label, body) => {
      const res = await post(body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'invalid_request' });
      expect(res.headers['cache-control']).toBe('no-store');
      expect(consume).not.toHaveBeenCalled();
    }
  );

  it('passes an unexpected error to the error handler', async () => {
    consume.mockRejectedValue(new Error('db down'));

    const res = await post({ code });

    expect(res.status).toBe(500);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('never logs the code', async () => {
    consume.mockResolvedValue({ ok: false, reason: 'used' });

    await post({ code });
    consume.mockResolvedValue({
      ok: true,
      jwt: 'session.jwt',
      expireOnClose: false,
    });
    await post({ code });

    const secretPart = code.split('_')[2];
    expect(loggedLines().join('\n')).not.toContain(secretPart);
    expect(loggedLines().join('\n')).not.toContain('session.jwt');
  });

  it('does not answer other methods', async () => {
    const res = await request(createApp()).get('/project/2/login-code');

    expect(res.status).toBe(404);
    expect(consume).not.toHaveBeenCalled();
  });
});
