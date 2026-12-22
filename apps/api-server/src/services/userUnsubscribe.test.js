import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';

import userUnsubscribe from './userUnsubscribe.js';

const {
  computeUnsubscribeHash,
  computeLegacyUnsubscribeHash,
  isValidUnsubscribeHash,
} = userUnsubscribe;

const LEGACY_HASH_S3CR3T_42_7 = '18c28e5f828fb1f8d1346a599e4e5378';

describe('computeUnsubscribeHash', () => {
  it('signs `{userId}.{projectId}` with HMAC-SHA256 keyed by the salt', () => {
    const expected = createHmac('sha256', 's3cr3t')
      .update('42.7')
      .digest('hex');
    expect(computeUnsubscribeHash(42, 7, 's3cr3t')).toBe(expected);
  });

  it('is deterministic and salt-sensitive', () => {
    expect(computeUnsubscribeHash(42, 7, 'a')).toBe(
      computeUnsubscribeHash(42, 7, 'a')
    );
    expect(computeUnsubscribeHash(42, 7, 'a')).not.toBe(
      computeUnsubscribeHash(42, 7, 'b')
    );
  });

  it('falls back to USER_ID_SALT from env when salt is omitted', () => {
    const prev = process.env.USER_ID_SALT;
    process.env.USER_ID_SALT = 'env-salt';
    const expected = createHmac('sha256', 'env-salt')
      .update('1.2')
      .digest('hex');
    expect(computeUnsubscribeHash(1, 2)).toBe(expected);
    if (prev === undefined) delete process.env.USER_ID_SALT;
    else process.env.USER_ID_SALT = prev;
  });
});

describe('computeLegacyUnsubscribeHash', () => {
  it('still produces the hash of links that were sent before', () => {
    expect(computeLegacyUnsubscribeHash(42, 7, 's3cr3t')).toBe(
      LEGACY_HASH_S3CR3T_42_7
    );
  });
});

describe('isValidUnsubscribeHash', () => {
  it('accepts a new link', () => {
    const hash = computeUnsubscribeHash(42, 7, 's3cr3t');
    expect(isValidUnsubscribeHash(42, 7, hash, 's3cr3t')).toBe(true);
  });

  it('accepts a link that was sent before', () => {
    expect(
      isValidUnsubscribeHash(42, 7, LEGACY_HASH_S3CR3T_42_7, 's3cr3t')
    ).toBe(true);
  });

  it('refuses a hash for another user or project', () => {
    const hash = computeUnsubscribeHash(42, 7, 's3cr3t');
    expect(isValidUnsubscribeHash(43, 7, hash, 's3cr3t')).toBe(false);
    expect(
      isValidUnsubscribeHash(42, 8, LEGACY_HASH_S3CR3T_42_7, 's3cr3t')
    ).toBe(false);
  });

  it('refuses a hash made with another salt', () => {
    const hash = computeUnsubscribeHash(42, 7, 'other');
    expect(isValidUnsubscribeHash(42, 7, hash, 's3cr3t')).toBe(false);
  });

  it('refuses a wrong, empty or malformed hash', () => {
    for (const hash of ['abc', '', undefined, null, 123, ['x']]) {
      expect(isValidUnsubscribeHash(42, 7, hash, 's3cr3t')).toBe(false);
    }
  });
});
