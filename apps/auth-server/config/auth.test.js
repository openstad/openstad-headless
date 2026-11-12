import { describe, expect, test } from 'vitest';

const { resolveDefaultRoleId } = require('./auth');

const client = (defaultRoleId) => ({ config: { defaultRoleId } });

describe('resolveDefaultRoleId', () => {
  test('accepts the member and anonymous roles', () => {
    expect(resolveDefaultRoleId(client('2'), 3)).toBe(2);
    expect(resolveDefaultRoleId(client(3), 2)).toBe(3);
  });

  test('ignores privileged roles from the client config', () => {
    for (const roleId of [1, '1', 4, '5', 'admin']) {
      expect(resolveDefaultRoleId(client(roleId), 2)).toBe(2);
    }
  });

  test('falls back when no default role is configured', () => {
    expect(resolveDefaultRoleId({ config: {} }, 3)).toBe(3);
    expect(resolveDefaultRoleId({}, 2)).toBe(2);
  });
});
