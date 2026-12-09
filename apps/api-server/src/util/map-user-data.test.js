import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const mapUserData = require('./map-user-data');

describe('mapUserData inherited keys', () => {
  afterEach(() => {
    delete Object.prototype.privacyConsentAt;
    delete Object.prototype.role;
    delete globalThis.__mapUserDataPwned;
  });

  it('does not eval keys inherited from Object.prototype', () => {
    Object.prototype.privacyConsentAt = 'globalThis.__mapUserDataPwned = 1';
    const res = mapUserData({ map: {}, user: { id: 1 } });
    expect(globalThis.__mapUserDataPwned).toBeUndefined();
    expect(res.privacyConsentAt).toBeUndefined();
  });

  it('does not read inherited role or user keys', () => {
    Object.prototype.role = 'superuser';
    const res = mapUserData({ map: {}, user: { id: 1 } });
    expect(Object.hasOwn(res, 'role')).toBe(false);
  });

  it('still evaluates own operator mapping functions', () => {
    const res = mapUserData({
      map: { name: "user => 'X' + user.name" },
      user: { name: 'Jan' },
    });
    expect(res.name).toBe('XJan');
  });
});
