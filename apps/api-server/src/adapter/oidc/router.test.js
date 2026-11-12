import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const oidcRouter = require('./router');

function createApp(router) {
  const app = express();
  app.use((req, res, next) => {
    req.project = { id: 1, config: {} };
    req.authConfig = {
      provider: 'oidc',
      clientId: 'client',
      clientSecret: 'secret',
      serverUrl: 'https://idp.example',
      serverUrlInternal: 'https://idp.example',
      serverExchangeCodePath: '/token',
      serverUserInfoPath: '/userinfo',
    };
    next();
  });
  app.use('/auth', router);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

describe('digest-login error handling', () => {
  let unhandled;
  const onUnhandled = (reason) => unhandled.push(reason);

  beforeEach(() => {
    unhandled = [];
    process.on('unhandledRejection', onUnhandled);
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    process.off('unhandledRejection', onUnhandled);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  it('oidc: responds 401 when the code exchange fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false }))
    );

    const res = await request(createApp(oidcRouter)).get(
      '/auth/project/1/digest-login?code=bogus'
    );
    await settle();

    expect(res.status).toBe(401);
    expect(unhandled).toEqual([]);
  });

  it('oidc: responds 401 when fetching user data fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) =>
        url.endsWith('/token')
          ? { ok: true, json: async () => ({ access_token: 'token' }) }
          : { ok: false }
      )
    );

    const res = await request(createApp(oidcRouter)).get(
      '/auth/project/1/digest-login?code=valid'
    );
    await settle();

    expect(res.status).toBe(401);
    expect(unhandled).toEqual([]);
  });
});
