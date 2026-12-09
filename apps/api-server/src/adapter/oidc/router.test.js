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

function createApp(router, projectConfig = {}, authOverrides = {}) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.project = { id: 1, config: projectConfig };
    req.authConfig = {
      provider: 'oidc',
      clientId: 'client',
      clientSecret: 'secret',
      serverUrl: 'https://idp.example',
      serverUrlInternal: 'https://idp.example',
      serverExchangeCodePath: '/token',
      serverUserInfoPath: '/userinfo',
      ...authOverrides,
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

describe('connect-user', () => {
  const db = require('../../db');
  let upsert;

  const tokenFor = (claims) =>
    `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;

  const connect = (
    users,
    { token = tokenFor({ azp: 'client' }), auth } = {}
  ) => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ sub: 'abc' }) }))
    );
    db.User.findOne = vi.fn(async () => null);
    upsert = db.User.upsert = vi.fn(async () => ({ id: 5, role: 'member' }));

    return request(createApp(oidcRouter, { users }, auth))
      .post('/auth/project/1/connect-user')
      .send({ iss: 'https://idp.example', access_token: token });
  };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('refuses to create a user when canCreateNewUsers is off', async () => {
    const res = await connect({ canCreateNewUsers: false });

    expect(res.status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('creates the user when canCreateNewUsers is on', async () => {
    const res = await connect({ canCreateNewUsers: true });

    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalled();
  });

  it('refuses a token issued to another client without calling the IdP', async () => {
    const res = await connect(
      { canCreateNewUsers: true },
      { token: tokenFor({ azp: 'other-client' }) }
    );

    expect(res.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('refuses an opaque token by default', async () => {
    const res = await connect({ canCreateNewUsers: true }, { token: 'opaque' });

    expect(res.status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('accepts an opaque token when the provider opts in', async () => {
    const res = await connect(
      { canCreateNewUsers: true },
      { token: 'opaque', auth: { allowUnboundAccessTokens: true } }
    );

    expect(res.status).toBe(200);
  });

  it('accepts a token whose aud lists this client', async () => {
    const res = await connect(
      { canCreateNewUsers: true },
      { token: tokenFor({ aud: ['api', 'client'] }) }
    );

    expect(res.status).toBe(200);
  });
});
