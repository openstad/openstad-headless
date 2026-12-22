import { describe, expect, test } from 'vitest';

const db = require('../../db');

const { validateAuthorizationClient } = require('./oauth2');

db.Client = { findOne: async () => ({ allowedDomains: ['example.nl'] }) };

const run = (uri) =>
  new Promise((resolve) =>
    validateAuthorizationClient('c', uri, 'offline', (err, c, out) =>
      resolve({ err, out })
    )
  );

describe('validateAuthorizationClient', () => {
  test('rejects a backslash redirect_uri that would escape the allowlist', async () => {
    const { err } = await run('https://example.nl\\@evil.example/?returnTo=\\');
    expect(err).toBeTruthy();
  });

  test('accepts and encodes a legitimate returnTo', async () => {
    const { err, out } = await run('https://example.nl/cb?returnTo=/a?b=1');
    expect(err).toBeNull();
    expect(out).toBe('https://example.nl/cb?returnTo=%2Fa%3Fb%3D1');
  });
});
