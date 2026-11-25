import express from 'express';
import { createRequire } from 'node:module';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('../db');
const { validate, validateLimiter } = require('./access-code');

const run = (body) =>
  new Promise((resolve) => {
    const req = { body, params: {} };
    validate(req, { json: resolve }, () => {});
  });

afterEach(() => vi.restoreAllMocks());

describe('accessCodeMw.validate', () => {
  it('rejects an array codeId without querying', async () => {
    const find = vi.spyOn(db.AccessCode, 'findOne');
    expect(await run({ codeId: ['A', 'B'], clientId: 'c1' })).toEqual({
      data: null,
    });
    expect(find).not.toHaveBeenCalled();
  });

  it('requires a clientId', async () => {
    const find = vi.spyOn(db.AccessCode, 'findOne');
    expect(await run({ codeId: 'A' })).toEqual({ data: null });
    expect(find).not.toHaveBeenCalled();
  });

  it('only looks the code up for the calling client', async () => {
    vi.spyOn(db.Client, 'findOne').mockResolvedValue({ id: 7 });
    const find = vi.spyOn(db.AccessCode, 'findOne').mockResolvedValue(null);

    expect(await run({ codeId: 'A', clientId: 'c1' })).toEqual({ data: null });
    expect(find.mock.calls[0][0].where).toEqual({
      code: 'A',
      clientId: 7,
      deletedAt: null,
    });
  });

  it('returns the code when it belongs to the client', async () => {
    vi.spyOn(db.Client, 'findOne').mockResolvedValue({ id: 7 });
    vi.spyOn(db.AccessCode, 'findOne').mockResolvedValue({ code: 'A' });
    expect(await run({ codeId: 'A', clientId: 'c1' })).toEqual({ data: 'A' });
  });
});

describe('validation endpoint rate limit', () => {
  it('blocks the 21st attempt from one public IP', async () => {
    vi.spyOn(db.Client, 'findOne').mockResolvedValue({ id: 7 });
    vi.spyOn(db.AccessCode, 'findOne').mockResolvedValue(null);
    const app = express();
    app.set('trust proxy', true);
    app.use(express.json());
    app.post('/api/validation/code/', validateLimiter, validate);

    const attempt = (i) =>
      request(app)
        .post('/api/validation/code/')
        .set('X-Forwarded-For', '203.0.113.9')
        .send({ codeId: `C${i}`, clientId: 'c1' });

    for (let i = 0; i < 20; i++) expect((await attempt(i)).status).toBe(200);
    const res = await attempt(20);
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ data: null });
  });
});
