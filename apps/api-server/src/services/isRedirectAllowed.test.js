import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');
const isRedirectAllowed = require('./isRedirectAllowed');

describe('isRedirectAllowed', () => {
  beforeEach(() => {
    db.Project.findByPk = async () => ({
      url: 'https://site.example.com',
      config: { allowedDomains: ['site.example.com'] },
    });
  });

  it('allows an https url on an allowed host', async () => {
    expect(await isRedirectAllowed(1, 'https://site.example.com/page')).toBe(
      true
    );
  });

  it('refuses a non-web scheme that carries an allowed host', async () => {
    expect(
      await isRedirectAllowed(1, 'javascript://site.example.com/%0aalert(1)')
    ).toBe(false);
    expect(await isRedirectAllowed(1, 'data://site.example.com/x')).toBe(false);
  });

  it('refuses a host that is not allowed', async () => {
    expect(await isRedirectAllowed(1, 'https://evil.example.org/')).toBe(false);
  });
});
