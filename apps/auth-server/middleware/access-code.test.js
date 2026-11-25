import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('../db');
const { validate } = require('./access-code');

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
