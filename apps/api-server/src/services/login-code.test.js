import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('../db');
const authSettings = require('../util/auth-settings');
const { mintJwt } = require('../adapter/openstad/inline-login');
const {
  CODE_TTL_SECONDS,
  createLoginCode,
  consumeLoginCode,
  hashLoginCode,
  parseLoginCode,
} = require('./login-code');

const secret = 'login-code-test-secret';
const sha256 = (value) =>
  crypto.createHash('sha256').update(value).digest('hex');
const decode = (token) => jwt.verify(token, secret);

const validInput = (overrides = {}) => ({
  projectId: 2,
  userId: 42,
  authProvider: 'openstad',
  jwtExpiresIn: 7 * 24 * 60 * 60,
  expireOnClose: false,
  ...overrides,
});

// Relative to now: a fixed date makes the signed jwt expire once the stored
// lifetime has passed, which breaks these tests on a later day.
const CREATED_AT = new Date(Date.now() - 60 * 1000);

const storedRow = (overrides = {}) => {
  const row = {
    id: 1,
    codeHash: 'hash',
    projectId: 2,
    userId: 42,
    authProvider: 'openstad',
    jwtExpiresIn: 7 * 24 * 60 * 60,
    expireOnClose: false,
    expiresAt: new Date(Date.now() + 60 * 1000),
    consumedAt: null,
    createdAt: CREATED_AT,
    ...overrides,
  };
  row.update = vi.fn(async (values) => Object.assign(row, values));
  return row;
};

let transaction;

beforeEach(() => {
  transaction = { LOCK: { UPDATE: 'UPDATE' } };
  vi.spyOn(db.sequelize, 'transaction').mockImplementation(async (fn) =>
    fn(transaction)
  );
  vi.spyOn(authSettings, 'config').mockResolvedValue({
    provider: 'openstad',
    jwtSecret: secret,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseLoginCode', () => {
  const random = 'A'.repeat(43);

  it('returns the project id of a well formed code', () => {
    expect(parseLoginCode(`olc1_2_${random}`)).toEqual({ projectId: 2 });
    expect(parseLoginCode(`olc1_1234_${'-_aZ09'.repeat(7)}a`)).toEqual({
      projectId: 1234,
    });
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 12345],
    ['an array', [`olc1_2_${random}`]],
    ['an object', { code: `olc1_2_${random}` }],
    ['an empty string', ''],
    ['a session jwt', 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.c2lnbmF0dXJl'],
    ['another prefix', `olc2_2_${random}`],
    ['project id 0', `olc1_0_${random}`],
    ['a leading zero', `olc1_02_${random}`],
    ['a negative project id', `olc1_-2_${random}`],
    ['a short random part', `olc1_2_${'A'.repeat(42)}`],
    ['a long random part', `olc1_2_${'A'.repeat(44)}`],
    ['padding', `olc1_2_${'A'.repeat(42)}=`],
    ['a trailing newline', `olc1_2_${random}\n`],
    ['a 10 KB value', `olc1_2_${'A'.repeat(10 * 1024)}`],
  ])('rejects %s', (label, value) => {
    expect(parseLoginCode(value)).toBeNull();
  });
});

describe('createLoginCode', () => {
  it('returns a code for the project and stores only its sha256 hash', async () => {
    const create = vi.spyOn(db.LoginCode, 'create').mockResolvedValue({});

    const code = await createLoginCode(validInput());

    expect(code).toMatch(/^olc1_2_[A-Za-z0-9_-]{43}$/);
    expect(parseLoginCode(code)).toEqual({ projectId: 2 });
    expect(create).toHaveBeenCalledTimes(1);
    const stored = create.mock.calls[0][0];
    expect(stored.codeHash).toBe(sha256(code));
    expect(stored.codeHash).toBe(hashLoginCode(code));
    expect(JSON.stringify(create.mock.calls)).not.toContain(code.split('_')[2]);
  });

  it('stores the session settings and an expiry of two minutes', async () => {
    const create = vi.spyOn(db.LoginCode, 'create').mockResolvedValue({});
    const before = Date.now();

    await createLoginCode(
      validInput({ jwtExpiresIn: 12 * 60 * 60, expireOnClose: true })
    );

    const stored = create.mock.calls[0][0];
    expect(stored).toMatchObject({
      projectId: 2,
      userId: 42,
      authProvider: 'openstad',
      jwtExpiresIn: 12 * 60 * 60,
      expireOnClose: true,
      consumedAt: null,
    });
    expect(CODE_TTL_SECONDS).toBe(120);
    const ttl = stored.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThanOrEqual(120 * 1000);
    expect(ttl).toBeLessThan(121 * 1000);
  });

  it('creates a different code every time', async () => {
    vi.spyOn(db.LoginCode, 'create').mockResolvedValue({});

    const first = await createLoginCode(validInput());
    const second = await createLoginCode(validInput());

    expect(first).not.toBe(second);
  });

  it.each([
    ['a missing project id', { projectId: undefined }],
    ['project id 0', { projectId: 0 }],
    ['a string project id', { projectId: '2' }],
    ['a fractional project id', { projectId: 2.5 }],
    ['a missing user id', { userId: undefined }],
    ['user id 0', { userId: 0 }],
    ['a missing auth provider', { authProvider: undefined }],
    ['an empty auth provider', { authProvider: '' }],
    ['a missing expiry', { jwtExpiresIn: undefined }],
    ['a string expiry', { jwtExpiresIn: '7d' }],
    ['a zero expiry', { jwtExpiresIn: 0 }],
    ['a missing expireOnClose', { expireOnClose: undefined }],
    ['a string expireOnClose', { expireOnClose: 'true' }],
  ])('throws and stores nothing for %s', async (label, overrides) => {
    const create = vi.spyOn(db.LoginCode, 'create').mockResolvedValue({});

    await expect(createLoginCode(validInput(overrides))).rejects.toThrow(
      /login code/
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('passes a database error on', async () => {
    vi.spyOn(db.LoginCode, 'create').mockRejectedValue(new Error('db down'));

    await expect(createLoginCode(validInput())).rejects.toThrow('db down');
  });
});

describe('consumeLoginCode', () => {
  const project = { id: 2 };
  const code = `olc1_2_${'B'.repeat(43)}`;

  it('locks the row, signs the session jwt and marks the code as used', async () => {
    const row = storedRow();
    const findOne = vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(row);

    const result = await consumeLoginCode({ code, project });

    expect(findOne).toHaveBeenCalledWith({
      where: { codeHash: sha256(code) },
      transaction,
      lock: 'UPDATE',
    });
    expect(result.ok).toBe(true);
    expect(result.expireOnClose).toBe(false);
    expect(row.update).toHaveBeenCalledWith(
      { consumedAt: expect.any(Date) },
      { transaction }
    );
    expect(authSettings.config).toHaveBeenCalledWith({
      project,
      useAuth: 'openstad',
    });
    const claims = decode(result.jwt);
    expect(claims).toMatchObject({
      userId: 42,
      authProvider: 'openstad',
      projectId: 2,
    });
  });

  it('signs the same claims as mintJwt', async () => {
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(storedRow());
    const minted = await mintJwt({
      authConfig: { provider: 'openstad', jwtSecret: secret },
      userId: 42,
      role: 'member',
      projectId: 2,
    });

    const result = await consumeLoginCode({ code, project });

    const strip = ({ iat, exp, ...claims }) => claims;
    expect(strip(decode(result.jwt))).toEqual(strip(decode(minted)));
  });

  it('signs through mintJwt', async () => {
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(storedRow());
    const inlineLogin = require('../adapter/openstad/inline-login');
    const mint = vi.spyOn(inlineLogin, 'mintJwt');

    await consumeLoginCode({ code, project });

    expect(mint).toHaveBeenCalledWith({
      authConfig: { provider: 'openstad', jwtSecret: secret },
      userId: 42,
      projectId: 2,
      expiresIn: 7 * 24 * 60 * 60,
      issuedAt: Math.floor(CREATED_AT.getTime() / 1000),
    });
  });

  it('issues the jwt at the time of login and keeps the stored lifetime', async () => {
    const createdAt = new Date(Date.now() - 90 * 1000);
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(
      storedRow({ createdAt, jwtExpiresIn: 12 * 60 * 60 })
    );

    const result = await consumeLoginCode({ code, project });

    const claims = decode(result.jwt);
    expect(claims.iat).toBe(Math.floor(createdAt.getTime() / 1000));
    expect(claims.exp - claims.iat).toBe(12 * 60 * 60);
  });

  it('returns expireOnClose from the row', async () => {
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(
      storedRow({ expireOnClose: true })
    );

    const result = await consumeLoginCode({ code, project });

    expect(result.expireOnClose).toBe(true);
  });

  it.each([
    ['unknown', () => null],
    ['used', () => storedRow({ consumedAt: new Date() })],
    ['expired', () => storedRow({ expiresAt: new Date(Date.now() - 1000) })],
    ['project_mismatch', () => storedRow({ projectId: 3 })],
  ])('refuses a code that is %s without using it', async (reason, makeRow) => {
    const row = makeRow();
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(row);

    const result = await consumeLoginCode({ code, project });

    expect(result).toEqual({ ok: false, reason });
    if (row) expect(row.update).not.toHaveBeenCalled();
    expect(authSettings.config).not.toHaveBeenCalled();
  });

  it('refuses a malformed code without a database lookup', async () => {
    const findOne = vi.spyOn(db.LoginCode, 'findOne');

    const result = await consumeLoginCode({ code: 'not-a-code', project });

    expect(result).toEqual({ ok: false, reason: 'malformed' });
    expect(findOne).not.toHaveBeenCalled();
  });

  it('refuses a code for another project without a database lookup', async () => {
    const findOne = vi.spyOn(db.LoginCode, 'findOne');

    const result = await consumeLoginCode({
      code: `olc1_3_${'B'.repeat(43)}`,
      project,
    });

    expect(result).toEqual({ ok: false, reason: 'project_mismatch' });
    expect(findOne).not.toHaveBeenCalled();
  });

  it('accepts a code only once', async () => {
    const row = storedRow();
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(row);

    const first = await consumeLoginCode({ code, project });
    const second = await consumeLoginCode({ code, project });

    expect(first.ok).toBe(true);
    expect(second).toEqual({ ok: false, reason: 'used' });
  });

  it('keeps the code unused when signing fails', async () => {
    const row = storedRow();
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(row);
    authSettings.config.mockResolvedValue({ provider: 'openstad' });

    await expect(consumeLoginCode({ code, project })).rejects.toThrow();
    expect(row.update).not.toHaveBeenCalled();
  });

  it('keeps the code unused when the auth config cannot be loaded', async () => {
    const row = storedRow();
    vi.spyOn(db.LoginCode, 'findOne').mockResolvedValue(row);
    authSettings.config.mockRejectedValue(new Error('no config'));

    await expect(consumeLoginCode({ code, project })).rejects.toThrow(
      'no config'
    );
    expect(row.update).not.toHaveBeenCalled();
  });
});
