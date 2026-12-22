import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const { assertJwtSecret } = require('./jwt-secret');
const { parseAuthHeader } = require('../middleware/parse-auth-header');

describe('jwt secret guard', () => {
  it.each([undefined, null, '', '  ', 'REPLACE THIS VALUE!!'])(
    'refuses %j at startup',
    (secret) => {
      expect(() => assertJwtSecret(secret)).toThrow(/jwtSecret/);
    }
  );

  it('accepts a real secret', () => {
    expect(() => assertJwtSecret('x'.repeat(32))).not.toThrow();
  });

  it('does not verify tokens signed with the placeholder secret', () => {
    const token = jwt.sign({ userId: 1 }, 'REPLACE THIS VALUE!!');
    expect(() =>
      parseAuthHeader(`Bearer ${token}`, { jwtSecret: 'REPLACE THIS VALUE!!' })
    ).toThrow(jwt.JsonWebTokenError);
  });

  it('does not verify tokens with an empty secret', () => {
    const token = jwt.sign({ userId: 1 }, 'anything');
    expect(() => parseAuthHeader(`Bearer ${token}`, { jwtSecret: '' })).toThrow(
      jwt.JsonWebTokenError
    );
  });
});
