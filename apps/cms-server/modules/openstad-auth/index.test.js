import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { middleware } = require('./index');

function setup({ existingUser }) {
  const self = {
    apos: {
      user: {
        find: () => ({
          permission: () => ({ toObject: async () => existingUser }),
        }),
        update: vi.fn(async (req, doc) => doc),
        insert: vi.fn(async (req, doc) => ({ ...doc, _id: 'new-id' })),
      },
      task: { getReq: () => ({}) },
    },
  };
  const req = {
    data: {
      isEditor: true,
      openstadUser: { id: 5, email: 'zoe@example.org' },
    },
    session: {},
    url: '/page',
    login: vi.fn((user, cb) => cb()),
  };
  const res = { redirect: vi.fn() };
  const next = vi.fn();
  return { self, req, res, next };
}

function setupAuthenticate({ cachedUser, lastCheck }) {
  const self = { apos: { permissions: { can: () => true } } };
  const req = {
    query: {},
    headers: {},
    get: () => 'cms.example.org',
    protocol: 'https',
    originalUrl: '/page',
    url: '/page',
    project: { id: 1 },
    data: {},
    session: {
      openstadLoginToken: 'jwt',
      openstadUser: cachedUser,
      openStadlastJWTCheck: lastCheck,
      save: vi.fn((cb) => cb()),
      destroy: vi.fn((cb) => cb()),
    },
  };
  const res = { redirect: vi.fn() };
  const next = vi.fn();
  return { self, req, res, next };
}

describe('authenticate', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the session when the /me check fails with a 5xx', async () => {
    const cachedUser = { id: 5, role: 'editor', email: 'zoe@example.org' };
    const lastCheck = Date.now() - 60 * 1000;
    const { self, req, res, next } = setupAuthenticate({
      cachedUser,
      lastCheck,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 503 }))
    );

    await middleware(self).authenticate(req, res, next);

    expect(req.session.destroy).not.toHaveBeenCalled();
    expect(res.redirect).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
    expect(req.data.isEditor).toBe(true);
    expect(req.session.openStadlastJWTCheck).toBe(lastCheck);
  });

  it('drops cached privileges after the grace window but keeps the session', async () => {
    const cachedUser = { id: 5, role: 'editor', email: 'zoe@example.org' };
    const lastCheck = Date.now() - 10 * 60 * 1000;
    const { self, req, res, next } = setupAuthenticate({
      cachedUser,
      lastCheck,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 503 }))
    );

    await middleware(self).authenticate(req, res, next);

    expect(req.session.destroy).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
    expect(req.data.isEditor).toBeUndefined();
  });

  it('destroys the session on a 4xx other than 429', async () => {
    const cachedUser = { id: 5, role: 'editor', email: 'zoe@example.org' };
    const { self, req, res, next } = setupAuthenticate({ cachedUser });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 401 }))
    );

    await middleware(self).authenticate(req, res, next);

    expect(req.session.destroy).toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('/');
  });

  it('destroys the session when /me returns no user', async () => {
    const cachedUser = { id: 5, role: 'editor', email: 'zoe@example.org' };
    const { self, req, res, next } = setupAuthenticate({ cachedUser });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }))
    );

    await middleware(self).authenticate(req, res, next);

    expect(req.session.destroy).toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('/');
    expect(next).not.toHaveBeenCalled();
  });
});

describe('aposAuthenticate', () => {
  it('updates an existing user without resending a password', async () => {
    const existingUser = {
      _id: 'existing-id',
      email: 'zoe@example.org',
      role: 'admin',
      title: 'zoe@example.org',
    };
    const { self, req, res, next } = setup({ existingUser });

    await middleware(self).aposAuthenticate(req, res, next);

    expect(self.apos.user.insert).not.toHaveBeenCalled();
    const [, doc] = self.apos.user.update.mock.calls[0];
    expect(doc._id).toBe('existing-id');
    expect(doc.role).toBe('editor');
    expect(doc).not.toHaveProperty('password');
    expect(req.login.mock.calls[0][0]._id).toBe('existing-id');
    expect(res.redirect).toHaveBeenCalledWith('/page');
  });

  it('inserts a new user without a password and logs in the inserted doc', async () => {
    const { self, req, res, next } = setup({ existingUser: null });

    await middleware(self).aposAuthenticate(req, res, next);

    expect(self.apos.user.update).not.toHaveBeenCalled();
    const [, doc] = self.apos.user.insert.mock.calls[0];
    expect(doc).not.toHaveProperty('password');
    expect(doc.username).toBe('openstad_org_5');
    expect(req.login.mock.calls[0][0]._id).toBe('new-id');
    expect(res.redirect).toHaveBeenCalledWith('/page');
  });

  it('passes a save error to next instead of logging in', async () => {
    const { self, req, res, next } = setup({ existingUser: null });
    self.apos.user.insert = vi.fn(async () => {
      throw new Error('duplicate key');
    });

    await middleware(self).aposAuthenticate(req, res, next);

    expect(req.login).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });
});

describe('authenticate picks up a login from the url', () => {
  const code = `olc1_1_${'H'.repeat(43)}`;
  const env = { ...process.env };

  function setupPickup({ query, originalUrl, session = {}, sitePrefix }) {
    const self = { apos: { permissions: { can: () => true } } };
    const req = {
      query,
      headers: {},
      get: () => 'cms.example.org',
      protocol: 'https',
      originalUrl,
      url: originalUrl,
      project: { id: 1 },
      sitePrefix,
      data: {},
      session: {
        save: vi.fn((cb) => cb()),
        destroy: vi.fn((cb) => cb()),
        // express-session replaces req.session with an empty one
        regenerate: vi.fn((cb) => {
          req.session = {
            save: req.session.save,
            destroy: req.session.destroy,
          };
          cb();
        }),
        ...session,
      },
    };
    const res = { redirect: vi.fn() };
    const next = vi.fn();
    return { self, req, res, next };
  }

  beforeEach(() => {
    process.env.API_URL_INTERNAL = 'http://api.internal';
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const loginCodeFetch = (status, body) =>
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
    );

  it('exchanges a login code of its project and stores the jwt in the session', async () => {
    const fetchMock = loginCodeFetch(200, { jwt: 'session.jwt' });
    vi.stubGlobal('fetch', fetchMock);
    const { self, req, res, next } = setupPickup({
      query: { openstadlogintoken: code, openstadprojectid: '1' },
      originalUrl: `/page?foo=bar&openstadlogintoken=${code}&openstadprojectid=1`,
      session: { openStadlastJWTCheck: Date.now() },
    });

    await middleware(self).authenticate(req, res, next);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.internal/auth/project/1/login-code');
    expect(JSON.parse(init.body)).toEqual({ code });
    expect(req.session.openstadLoginToken).toBe('session.jwt');
    expect(req.session.openStadlastJWTCheck).toBe(0);
    expect(res.redirect).toHaveBeenCalledWith('/page?foo=bar');
    expect(next).not.toHaveBeenCalled();
  });

  it('regenerates the session id before storing the jwt', async () => {
    vi.stubGlobal('fetch', loginCodeFetch(200, { jwt: 'session.jwt' }));
    const { self, req, res, next } = setupPickup({
      query: { openstadlogintoken: code, openstadprojectid: '1' },
      originalUrl: `/page?openstadlogintoken=${code}&openstadprojectid=1`,
      session: { fixated: true },
    });
    const oldSession = req.session;

    await middleware(self).authenticate(req, res, next);

    expect(oldSession.regenerate).toHaveBeenCalledTimes(1);
    expect(req.session).not.toBe(oldSession);
    expect(oldSession.openstadLoginToken).toBeUndefined();
    expect(req.session.openstadLoginToken).toBe('session.jwt');
    expect(req.session.fixated).toBeUndefined();
  });

  it('keeps the existing session when the code is refused', async () => {
    vi.stubGlobal('fetch', loginCodeFetch(400, { status: 'invalid_code' }));
    const { self, req, res, next } = setupPickup({
      query: { openstadlogintoken: code, openstadprojectid: '1' },
      originalUrl: `/page?openstadlogintoken=${code}&openstadprojectid=1`,
      session: { openstadLoginToken: 'existing.jwt' },
    });

    await middleware(self).authenticate(req, res, next);

    expect(req.session.openstadLoginToken).toBe('existing.jwt');
    expect(req.session.destroy).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('/page');
  });

  it('leaves a login code of another project in the url for its widget', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const otherCode = `olc1_2_${'H'.repeat(43)}`;
    const { self, req, res, next } = setupPickup({
      query: { openstadlogintoken: otherCode, openstadprojectid: '2' },
      originalUrl: `/page?openstadlogintoken=${otherCode}&openstadprojectid=2`,
    });

    await middleware(self).authenticate(req, res, next);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.redirect).not.toHaveBeenCalled();
    expect(req.session.openstadLoginToken).toBeUndefined();
    expect(next).toHaveBeenCalled();
  });

  it('ignores a jwt in the url and keeps the session', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { self, req, res } = setupPickup({
      query: { openstadlogintoken: 'some.jwt.value', openstadprojectid: '1' },
      originalUrl:
        '/page?foo=bar&openstadlogintoken=some.jwt.value&openstadprojectid=1',
      session: { openstadLoginToken: 'existing.jwt' },
    });

    await middleware(self).authenticate(req, res, vi.fn());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(req.session.openstadLoginToken).toBe('existing.jwt');
    expect(req.session.destroy).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith('/page?foo=bar');
    const logged = console.log.mock.calls.map((call) => call.join(' '));
    expect(logged.some((line) => line.includes('not a login code'))).toBe(true);
  });

  it('removes the site prefix from the return path', async () => {
    vi.stubGlobal('fetch', loginCodeFetch(200, { jwt: 'session.jwt' }));
    const { self, req, res } = setupPickup({
      query: { openstadlogintoken: code },
      originalUrl: `/site/page?openstadlogintoken=${code}`,
      sitePrefix: 'site',
    });

    await middleware(self).authenticate(req, res, vi.fn());

    expect(res.redirect).toHaveBeenCalledWith('/page');
  });

  it.each([
    [
      'a protocol-relative path',
      '//evil.example/?openstadlogintoken=x&code=abc',
      undefined,
    ],
    ['a backslash path', '/\\evil.example/?openstadlogintoken=x', undefined],
    [
      'a path that becomes // after the site prefix strip',
      '/site//evil.example/?openstadlogintoken=x',
      'site',
    ],
  ])(
    'never redirects off-site for %s',
    async (_label, originalUrl, sitePrefix) => {
      vi.stubGlobal('fetch', vi.fn());
      const { self, req, res } = setupPickup({
        query: { openstadlogintoken: 'x' },
        originalUrl,
        sitePrefix,
      });

      await middleware(self).authenticate(req, res, vi.fn());

      expect(res.redirect).toHaveBeenCalledWith('/');
    }
  );

  it('never logs the code or the jwt', async () => {
    vi.stubGlobal('fetch', loginCodeFetch(200, { jwt: 'session.jwt' }));
    const { self, req, res } = setupPickup({
      query: { openstadlogintoken: code },
      originalUrl: `/page?openstadlogintoken=${code}`,
    });

    await middleware(self).authenticate(req, res, vi.fn());

    const logged = console.log.mock.calls
      .map((call) => call.join(' '))
      .join('\n');
    expect(logged).not.toContain(code.split('_')[2]);
    expect(logged).not.toContain('session.jwt');
  });
});
