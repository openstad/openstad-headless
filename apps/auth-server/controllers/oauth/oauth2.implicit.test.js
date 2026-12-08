import { afterEach, describe, expect, test, vi } from 'vitest';

const path = require.resolve('./oauth2');
const load = () => {
  delete require.cache[path];
  return require('./oauth2');
};
const types = (m) => m.server._reqParsers.flatMap((p) => p.type?._items ?? []);

afterEach(() => {
  vi.unstubAllEnvs();
  delete require.cache[path];
});

describe('implicit grant registration', () => {
  test('is not registered by default', () => {
    vi.stubEnv('AUTH_ALLOW_IMPLICIT_GRANT', '');
    const t = types(load());
    expect(t).toContain('code');
    expect(t).not.toContain('token');
  });

  test('is registered when AUTH_ALLOW_IMPLICIT_GRANT=true', () => {
    vi.stubEnv('AUTH_ALLOW_IMPLICIT_GRANT', 'true');
    expect(types(load())).toContain('token');
  });
});
