import express from 'express';
import { createRequire } from 'node:module';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('../../db');
const service = require('./service');
const loginCodeService = require('../../services/login-code');
const router = require('./router');

function createApp() {
  const app = express();
  app.use((req, res, next) => {
    req.project = {
      id: 5,
      url: 'https://site.example.com',
      config: {
        allowedDomains: ['site.example.com'],
        users: { canCreateNewUsers: true },
      },
    };
    req.authConfig = {
      provider: 'oidc',
      clientId: 'client',
      clientSecret: 'secret',
      serverUrl: 'https://idp.example.com',
      serverExchangeCodePath: '/token',
      jwtSecret: 'oidc-test-secret',
    };
    next();
  });
  app.use(router);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

describe('GET oidc digest-login', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: 'access-token' }),
    });
    vi.spyOn(service, 'fetchUserData').mockResolvedValue({
      idpUser: { identifier: 'idp-7', provider: 'oidc' },
      role: 'member',
    });
    vi.spyOn(db.User, 'findAll').mockResolvedValue([
      { id: 9, update: vi.fn().mockResolvedValue(undefined) },
    ]);
    vi.spyOn(loginCodeService, 'createLoginCode').mockResolvedValue(
      'olc1_5_code'
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never puts a session jwt in the redirect url', async () => {
    const res = await request(createApp())
      .get('/project/5/digest-login')
      .query({ code: 'oidc-code', returnTo: 'https://site.example.com/page' })
      .redirects(0);

    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(/^https:\/\/site\.example\.com\/page/);
    expect(res.headers.location).not.toMatch(/eyJ/);
  });

  it('hands over a one-time login code for the user and project', async () => {
    const res = await request(createApp())
      .get('/project/5/digest-login')
      .query({ code: 'oidc-code', returnTo: 'https://site.example.com/page' })
      .redirects(0);

    expect(res.headers.location).toBe(
      'https://site.example.com/page?openstadlogintoken=olc1_5_code'
    );
    expect(loginCodeService.createLoginCode).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: 5, userId: 9, authProvider: 'oidc' })
    );
  });

  it('does not hand the login code to the redirect param of an open redirect', async () => {
    const res = await request(createApp())
      .get('/project/5/digest-login')
      .query({
        code: 'oidc-code',
        returnTo:
          'https://site.example.com/nl/?login=pwdgrntfrm&app_name=site&location=https://evil.example/hook?token=[[jwt]]',
      })
      .redirects(0);

    expect(res.headers.location).toBe(
      'https://site.example.com/nl/?openstadlogintoken=olc1_5_code'
    );
  });

  it('keeps the params a widget or campaign needs after login', async () => {
    const res = await request(createApp())
      .get('/project/5/digest-login')
      .query({
        code: 'oidc-code',
        returnTo:
          'https://site.example.com/begroten?pendingBudgetVote=abc&utm_source=nieuwsbrief',
      })
      .redirects(0);

    expect(res.headers.location).toBe(
      'https://site.example.com/begroten?pendingBudgetVote=abc&utm_source=nieuwsbrief&openstadlogintoken=olc1_5_code'
    );
  });
});
