import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const db = require('../db');
const passwordResetMw = require('./passwordReset');

const run = (req) =>
  new Promise((resolve) => passwordResetMw.validate(req, {}, resolve));

let original;
beforeEach(() => {
  original = db.PasswordResetToken;
  db.PasswordResetToken = { findOne: vi.fn().mockResolvedValue(null) };
});
afterEach(() => {
  db.PasswordResetToken = original;
});

describe('passwordReset.validate', () => {
  test('looks up a single string token', async () => {
    await run({ query: { token: 'abc' }, body: {} });
    expect(db.PasswordResetToken.findOne).toHaveBeenCalledTimes(1);
    expect(db.PasswordResetToken.findOne.mock.calls[0][0].where.token).toBe(
      'abc'
    );
  });

  test('rejects a list of tokens without querying the database', async () => {
    const err = await run({ query: {}, body: { token: ['a', 'b'] } });
    expect(err).toBeInstanceOf(Error);
    expect(db.PasswordResetToken.findOne).not.toHaveBeenCalled();
  });
});
