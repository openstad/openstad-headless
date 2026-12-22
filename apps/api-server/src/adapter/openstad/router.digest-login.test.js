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
const router = require('./router');

function createApp() {
  const app = express();
  app.use((req, res, next) => {
    req.project = {
      id: 4,
      url: 'https://site.example.com',
      config: { allowedDomains: ['site.example.com'] },
    };
    req.authConfig = { provider: 'openstad' };
    next();
  });
  app.use(router);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

describe('digest-login returnTo handling', () => {
  it.each(['%25', '%E0%A4%A'])(
    'responds 400 for malformed returnTo %s',
    async (returnTo) => {
      const res = await request(createApp()).get(
        `/project/4/digest-login?returnTo=${returnTo}`
      );
      expect(res.status).toBe(400);
    }
  );
});

describe('GET digest-login', () => {
  it('answers 403 instead of crashing when the auth code is missing', async () => {
    const res = await request(createApp())
      .get('/project/4/digest-login')
      .query({ returnTo: 'https://site.example.com/page' })
      .timeout(2000);

    expect(res.status).toBe(403);
  });
});

describe('GET digest-login redirect checks', () => {
  afterEach(() => vi.restoreAllMocks());

  const loggedRefusal = (log) =>
    log.mock.calls
      .map((call) => String(call[0]))
      .find((line) => line.includes('[digest-login]'));

  it('tags the redirect with the project id of the request, not the raw route parameter', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    const res = await request(createApp())
      .get('/project/4%26x%3D1/digest-login')
      .query({ returnTo: 'https://elsewhere.example.com/page' })
      .timeout(2000);

    expect(res.status).toBe(500);
    expect(loggedRefusal(log)).toContain('openstadprojectid=4');
    expect(loggedRefusal(log)).not.toContain('x=1');
  });

  it('says that https is required when the domain is allowed but the url is plain http in production', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const env = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    delete process.env.FORCE_HTTP;

    try {
      const res = await request(createApp())
        .get('/project/4/digest-login')
        .query({ returnTo: 'http://site.example.com/page' })
        .timeout(2000);

      expect(res.body).toEqual({ status: 'Redirect url must use https' });
      expect(loggedRefusal(log)).toContain('https required');
    } finally {
      process.env.NODE_ENV = env;
    }
  });
});

describe('GET digest-login hands over a login code instead of the session jwt', () => {
  const db = require('../../db');
  const service = require('./service');
  const loginCodeService = require('../../services/login-code');

  const loginCode = `olc1_4_${'D'.repeat(43)}`;
  const env = { ...process.env };
  let createLoginCode;
  let log;

  const appFor = ({ projectId = 4 } = {}) => {
    const app = express();
    app.use((req, res, next) => {
      req.project = {
        id: projectId,
        url: 'https://site.example.com',
        config: {
          allowedDomains: ['site.example.com'],
          users: { canCreateNewUsers: true },
        },
      };
      req.authConfig = {
        provider: 'openstad',
        clientId: 'client',
        clientSecret: 'secret',
        serverUrlInternal: 'http://auth.local',
      };
      next();
    });
    app.use(router);
    app.use((err, req, res, next) => {
      res.status(err.status || 500).json({ error: err.message });
    });
    return app;
  };

  const login = ({ projectId = 4, query = {} } = {}) =>
    request(appFor({ projectId }))
      .get(`/project/${projectId}/digest-login`)
      .query({ code: 'oauth-code', ...query })
      .redirects(0)
      .timeout(2000);

  const withRole = (role) => {
    vi.spyOn(service, 'fetchUserData').mockResolvedValue({
      idpUser: { identifier: '7', provider: 'openstad' },
      role,
      name: 'Test',
    });
  };

  beforeEach(() => {
    delete process.env.SESSION_EXPIRE_ON_CLOSE;
    delete process.env.MULTI_PROJECT_LOGIN;
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: 'access-token' }),
    });
    vi.spyOn(db.User, 'findAll').mockResolvedValue([
      { id: 42, update: vi.fn().mockResolvedValue(undefined) },
    ]);
    createLoginCode = vi
      .spyOn(loginCodeService, 'createLoginCode')
      .mockResolvedValue(loginCode);
    withRole('member');
  });

  afterEach(() => {
    process.env = { ...env };
    vi.restoreAllMocks();
  });

  it('redirects with the login code for a bare return url', async () => {
    const res = await login({
      query: { returnTo: 'https://site.example.com/page' },
    });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(
      `https://site.example.com/page?openstadlogintoken=${loginCode}&openstadprojectid=4`
    );
    expect(res.headers.location).not.toMatch(/eyJ/);
    expect(createLoginCode).toHaveBeenCalledWith({
      projectId: 4,
      userId: 42,
      authProvider: 'openstad',
      jwtExpiresIn: 7 * 24 * 60 * 60,
      expireOnClose: false,
    });
  });

  it('sends its own digest-login url as redirect_uri when exchanging the code', async () => {
    const config = require('config');
    await login({ query: { returnTo: 'https://site.example.com/page' } });

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('http://auth.local/oauth/token');
    expect(JSON.parse(init.body).redirect_uri).toBe(
      `${config.url}/auth/project/4/digest-login`
    );
  });

  it('puts the login code only in openstadlogintoken', async () => {
    const res = await login({
      query: {
        returnTo:
          'https://site.example.com/page?openstadlogintoken=[[jwt]]&again=[[jwt]]',
      },
    });

    expect(res.headers.location).toBe(
      `https://site.example.com/page?openstadlogintoken=${loginCode}&openstadprojectid=4`
    );
  });

  it('does not hand the login code to the redirect param of an open redirect', async () => {
    const res = await login({
      query: {
        returnTo:
          'https://site.example.com/nl/?login=pwdgrntfrm&app_name=site&location=https://evil.example/hook?token=[[jwt]]',
      },
    });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(
      `https://site.example.com/nl/?openstadprojectid=4&openstadlogintoken=${loginCode}`
    );
  });

  it('keeps the params a widget or campaign needs after login', async () => {
    const res = await login({
      query: {
        returnTo:
          'https://site.example.com/begroten?pendingBudgetVote=abc&utm_source=nieuwsbrief',
      },
    });

    expect(res.headers.location).toBe(
      `https://site.example.com/begroten?pendingBudgetVote=abc&utm_source=nieuwsbrief&openstadlogintoken=${loginCode}&openstadprojectid=4`
    );
  });

  it('keeps expireOnClose for a member when sessions expire on close', async () => {
    process.env.SESSION_EXPIRE_ON_CLOSE = 'true';

    const res = await login({
      query: { returnTo: 'https://site.example.com/page' },
    });

    expect(res.headers.location).toContain('&expireOnClose=1');
    expect(createLoginCode).toHaveBeenCalledWith(
      expect.objectContaining({ expireOnClose: true })
    );
  });

  it('gives an editor the short lifetime and no expireOnClose', async () => {
    process.env.SESSION_EXPIRE_ON_CLOSE = 'true';
    withRole('editor');

    const res = await login({
      query: { returnTo: 'https://site.example.com/page' },
    });

    expect(res.headers.location).not.toContain('expireOnClose');
    expect(createLoginCode).toHaveBeenCalledWith(
      expect.objectContaining({
        jwtExpiresIn: 12 * 60 * 60,
        expireOnClose: false,
      })
    );
  });

  it('never logs the login code or the redirect url', async () => {
    await login({ query: { returnTo: 'https://site.example.com/page' } });

    const logged = log.mock.calls.map((call) => call.join(' ')).join('\n');
    expect(logged).toContain('[digest-login] complete');
    expect(logged).not.toContain(loginCode.split('_')[2]);
    expect(logged).not.toContain('openstadlogintoken');
  });

  it('answers 500 and does not redirect when the code cannot be stored', async () => {
    createLoginCode.mockRejectedValue(new Error('db down'));

    const res = await login({
      query: { returnTo: 'https://site.example.com/page' },
    });

    expect(res.status).toBe(500);
    expect(res.headers.location).toBeUndefined();
  });

  it('creates no code for a member on the admin project', async () => {
    const res = await login({
      projectId: 1,
      query: { returnTo: 'https://site.example.com/page' },
    });

    expect(res.status).toBe(403);
    expect(createLoginCode).not.toHaveBeenCalled();
  });

  it('posts the login code from the popup page and uses it in the fallback', async () => {
    process.env.MULTI_PROJECT_LOGIN = 'true';

    const res = await login({
      query: { returnTo: 'https://site.example.com/page', popup: '1' },
    });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain(
      `{"type":"openstad-login","projectId":4,"code":"${loginCode}"}`
    );
    expect(res.text).toContain(
      `window.location.replace("https://site.example.com/page?openstadlogintoken=${loginCode}&openstadprojectid=4");`
    );
    expect(res.text).not.toMatch(/eyJ/);
    expect(res.text).not.toContain('"jwt"');
  });
});
