import { mutate } from 'swr';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { LocalStorage } from '../../../lib/local-storage';
import {
  applyJwt,
  consumeLoginTokenFromUrl,
  pickInitialUser,
  refreshCurrentUser,
  refreshCurrentUserOnAuthChange,
  removeExpireOnCloseFromUrl,
  revokeKnownLogins,
} from './use-current-user';

let capturedFetcher;
let swrData;
vi.mock('swr', () => ({
  default: (_key, fetcher) => {
    capturedFetcher = fetcher;
    return { data: swrData, error: undefined, isLoading: true };
  },
  mutate: vi.fn(),
}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal()),
  useEffect: () => {},
}));

const { default: useCurrentUser } = await import('./use-current-user');

function createLocalStorage(initial = {}) {
  const items = { ...initial };
  return {
    getItem: (key) => items[key] ?? null,
    setItem: (key, value) => {
      items[key] = String(value);
    },
  };
}

function createSharedApi(fetchMe) {
  return { currentUserJWT: 'valid', user: { fetchMe } };
}

function runGetCurrentUser(store, props = {}) {
  useCurrentUser.call(store, props);
  return capturedFetcher();
}

const API_URL = 'http://api.local';

function unexpiredJwt(name) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256' })}.${encode({ exp, name })}.sig`;
}

describe('consumeLoginTokenFromUrl', () => {
  const codeFor = (projectId) => `olc1_${projectId}_${'N'.repeat(43)}`;

  test('returns the code of this project and the url without it', () => {
    const result = consumeLoginTokenFromUrl({
      search: `?foo=bar&openstadlogintoken=${codeFor(2)}&openstadprojectid=2`,
      projectId: 2,
    });

    expect(result).toEqual({
      code: codeFor(2),
      ignored: false,
      search: '?foo=bar',
    });
  });

  test('takes a code without openstadprojectid by its own project id', () => {
    expect(
      consumeLoginTokenFromUrl({
        search: `?openstadlogintoken=${codeFor(2)}`,
        projectId: '2',
      }).code
    ).toBe(codeFor(2));
  });

  test('leaves the code of another project alone', () => {
    const search = `?openstadlogintoken=${codeFor(3)}&openstadprojectid=3`;

    expect(consumeLoginTokenFromUrl({ search, projectId: 2 })).toEqual({
      code: null,
      ignored: false,
      search,
    });
  });

  test('does not trust a project id that contradicts the code', () => {
    const search = `?openstadlogintoken=${codeFor(3)}&openstadprojectid=2`;

    expect(consumeLoginTokenFromUrl({ search, projectId: 2 })).toEqual({
      code: null,
      ignored: false,
      search,
    });
  });

  test('ignores a jwt for this project and returns the url without it', () => {
    expect(
      consumeLoginTokenFromUrl({
        search: '?foo=bar&openstadlogintoken=jwt-x&openstadprojectid=2',
        projectId: 2,
      })
    ).toEqual({ code: null, ignored: true, search: '?foo=bar' });
  });

  test('ignores a jwt without openstadprojectid for every project', () => {
    for (const projectId of [1, 2]) {
      expect(
        consumeLoginTokenFromUrl({
          search: '?openstadlogintoken=jwt-x',
          projectId,
        })
      ).toEqual({ code: null, ignored: true, search: '' });
    }
  });

  test('leaves a jwt for another project to that project', () => {
    const search = '?openstadlogintoken=jwt-x&openstadprojectid=2';

    expect(consumeLoginTokenFromUrl({ search, projectId: 1 })).toEqual({
      code: null,
      ignored: false,
      search,
    });
  });

  test('returns nothing when the url has no token', () => {
    expect(
      consumeLoginTokenFromUrl({ search: '?foo=bar', projectId: 1 })
    ).toEqual({ code: null, ignored: false, search: '?foo=bar' });
  });
});

describe('removeExpireOnCloseFromUrl', () => {
  test('keeps the login token when expireOnClose is the first parameter', () => {
    expect(
      removeExpireOnCloseFromUrl(
        'http://x/w.html?expireOnClose=1&openstadlogintoken=jwt-x&openstadprojectid=3'
      )
    ).toBe('http://x/w.html?openstadlogintoken=jwt-x&openstadprojectid=3');
  });

  test('removes a trailing expireOnClose', () => {
    expect(
      removeExpireOnCloseFromUrl('http://x/w.html?a=1&expireOnClose=1')
    ).toBe('http://x/w.html?a=1');
  });

  test('keeps the hash and leaves a url without the parameter alone', () => {
    expect(removeExpireOnCloseFromUrl('http://x/w.html?a=1#top')).toBe(
      'http://x/w.html?a=1#top'
    );
  });

  test('leaves the login code readable after removing expireOnClose', () => {
    const code = `olc1_3_${'S'.repeat(43)}`;
    const cleaned = new URL(
      removeExpireOnCloseFromUrl(
        `http://x/w.html?expireOnClose=1&openstadlogintoken=${code}&openstadprojectid=3`
      )
    );

    const result = consumeLoginTokenFromUrl({
      search: cleaned.search,
      projectId: 3,
    });

    expect(result.code).toBe(code);
  });
});

describe('pickInitialUser', () => {
  test('uses the global user when its projectId matches', () => {
    const globalUser = { id: 12, jwt: 'jwt-1', projectId: 1 };

    expect(
      pickInitialUser({ globalUser, propsUser: undefined, projectId: 1 })
    ).toBe(globalUser);
  });

  test('ignores the global user of another project', () => {
    const globalUser = { id: 12, jwt: 'jwt-1', projectId: 1 };

    expect(
      pickInitialUser({ globalUser, propsUser: undefined, projectId: 2 })
    ).toEqual({});
  });

  test('uses a global user without projectId for every widget (backwards compatible)', () => {
    const globalUser = { id: 12, jwt: 'jwt-1' };

    expect(
      pickInitialUser({ globalUser, propsUser: undefined, projectId: 1 })
    ).toBe(globalUser);
    expect(
      pickInitialUser({ globalUser, propsUser: undefined, projectId: 2 })
    ).toBe(globalUser);
  });

  test('falls back to the props user when the global user is for another project', () => {
    const globalUser = { id: 12, jwt: 'jwt-1', projectId: 1 };
    const propsUser = { id: 34, jwt: 'jwt-2' };

    expect(pickInitialUser({ globalUser, propsUser, projectId: 2 })).toBe(
      propsUser
    );
  });
});

describe('applyJwt', () => {
  let originalWindow;
  let stored;

  beforeEach(() => {
    originalWindow = global.window;
    stored = {};
    global.window = Object.assign(new EventTarget(), {
      localStorage: {
        getItem: (key) => (key in stored ? stored[key] : null),
        setItem: (key, value) => {
          stored[key] = String(value);
        },
        removeItem: (key) => {
          delete stored[key];
        },
      },
    });
  });

  afterEach(() => {
    global.window = originalWindow;
    vi.clearAllMocks();
  });

  test('stores the jwt with its api url, uses it for requests and announces the change for its project', async () => {
    const api = { apiUrl: 'http://api.local' };
    const announced = vi.fn();
    window.addEventListener('osc-auth-changed', announced);

    applyJwt({
      storage: new LocalStorage({ projectId: 3 }),
      api,
      projectId: 3,
      jwt: 'jwt-3',
    });
    await Promise.resolve();

    expect(JSON.parse(stored.openstad)['3'].openStadUser).toEqual({
      jwt: 'jwt-3',
      apiUrl: 'http://api.local',
    });
    expect(api.currentUserJWT).toBe('jwt-3');
    expect(mutate).toHaveBeenCalledWith({ type: 'current-user', projectId: 3 });
    expect(announced).toHaveBeenCalledTimes(1);
    expect(announced.mock.calls[0][0].detail).toEqual({ projectIds: ['3'] });
  });
});

describe('refreshing the current user after an auth change', () => {
  beforeEach(() => {
    mutate.mockClear();
  });

  test('fetches the user of a project once for all requests in the same tick', async () => {
    refreshCurrentUser(6);
    refreshCurrentUser(6);
    refreshCurrentUser(7);

    expect(mutate).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(mutate.mock.calls).toEqual([
      [{ type: 'current-user', projectId: 6 }],
      [{ type: 'current-user', projectId: 7 }],
    ]);

    refreshCurrentUser(6);
    await Promise.resolve();
    expect(mutate).toHaveBeenCalledTimes(3);
  });

  test('only refreshes when the change concerns its own project or is not specified', async () => {
    const onAuthChangeFor6 = refreshCurrentUserOnAuthChange(6);

    onAuthChangeFor6(['7']);
    await Promise.resolve();
    expect(mutate).not.toHaveBeenCalled();

    onAuthChangeFor6(['6', '7']);
    await Promise.resolve();
    onAuthChangeFor6(null);
    await Promise.resolve();
    expect(mutate.mock.calls).toEqual([
      [{ type: 'current-user', projectId: 6 }],
      [{ type: 'current-user', projectId: 6 }],
    ]);
  });
});

describe('useCurrentUser with a shared API instance', () => {
  let originalWindow;
  let originalDocument;

  beforeEach(() => {
    originalWindow = global.window;
    originalDocument = global.document;
    global.window = {
      location: { search: '', href: 'https://example.com/' },
      localStorage: createLocalStorage({
        openstad: JSON.stringify({ 6: { openStadUser: { jwt: 'valid' } } }),
      }),
    };
    global.document = { cookie: '' };
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    global.window = originalWindow;
    global.document = originalDocument;
    vi.restoreAllMocks();
  });

  test('skips /me for a store without projectId', async () => {
    const fetchMe = vi.fn().mockRejectedValue(new Error('Failed to fetch'));
    const api = createSharedApi(fetchMe);
    global.globalOpenStadUser = { jwt: 'valid' };

    try {
      await expect(
        runGetCurrentUser({ projectId: undefined, api, refresh: vi.fn() })
      ).resolves.toEqual({});
    } finally {
      delete global.globalOpenStadUser;
    }
    expect(fetchMe).not.toHaveBeenCalled();
    expect(api.currentUserJWT).toBe('valid');
  });

  test('failed /me keeps the shared JWT', async () => {
    const api = createSharedApi(
      vi.fn().mockRejectedValue(new Error('Failed to fetch'))
    );

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({});
    expect(api.currentUserJWT).toBe('valid');
  });

  test('/me without user keeps the shared JWT', async () => {
    const api = createSharedApi(vi.fn().mockResolvedValue({}));

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({});
    expect(api.currentUserJWT).toBe('valid');
  });
});

describe('useCurrentUser logout and cross-tab writes', () => {
  let originalWindow;
  let originalDocument;
  let originalHistory;

  const stored = () =>
    JSON.parse(global.window.localStorage.getItem('openstad'));

  function setup({ search = '', projects }) {
    global.history = { state: null, replaceState: vi.fn() };
    global.window = {
      location: {
        search,
        href: `https://example.com/${search}`,
        pathname: '/',
        hash: '',
      },
      history: global.history,
      localStorage: createLocalStorage({ openstad: JSON.stringify(projects) }),
    };
  }

  beforeEach(() => {
    originalWindow = global.window;
    originalDocument = global.document;
    originalHistory = global.history;
    global.document = { cookie: '' };
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    global.window = originalWindow;
    global.document = originalDocument;
    global.history = originalHistory;
    delete global.globalOpenStadUser;
    vi.restoreAllMocks();
  });

  function cmsRenderedLogin(projectId) {
    global.globalOpenStadUser = { id: 12, jwt: 'jwt-cms', projectId };
    return {
      currentUserJWT: null,
      apiUrl: API_URL,
      user: { fetchMe: vi.fn().mockResolvedValue({ id: 12, role: 'member' }) },
    };
  }

  test('a login rendered by the cms replaces a stored anonymous account', async () => {
    setup({
      projects: {
        23: {
          openStadUser: { id: 5, role: 'anonymous', jwt: 'jwt-anonymous' },
        },
      },
    });
    const api = cmsRenderedLogin(23);

    await expect(
      runGetCurrentUser(
        { projectId: 23, api, refresh: vi.fn() },
        { projectId: 23 }
      )
    ).resolves.toEqual({ id: 12, role: 'member' });
    expect(api.currentUserJWT).toBe('jwt-cms');
    expect(stored()[23].openStadUser.jwt).toBe('jwt-cms');
  });

  test('a stored member login is kept over the login rendered by the cms', async () => {
    setup({
      projects: {
        24: { openStadUser: { id: 7, role: 'member', jwt: 'jwt-member' } },
      },
    });
    const api = cmsRenderedLogin(24);

    await runGetCurrentUser(
      { projectId: 24, api, refresh: vi.fn() },
      { projectId: 24 }
    );
    expect(api.currentUserJWT).toBe('jwt-member');
  });

  test('uses the login rendered by the cms on the first load with multi-project login', async () => {
    setup({ projects: {} });
    const api = cmsRenderedLogin(21);

    await expect(
      runGetCurrentUser(
        { projectId: 21, api, refresh: vi.fn() },
        { projectId: 21, multiProjectLogin: true }
      )
    ).resolves.toEqual({ id: 12, role: 'member' });
    expect(stored()[21].openStadUser.jwt).toBe('jwt-cms');
  });

  test('does not write the login rendered by the cms back after a logout in another tab with multi-project login', async () => {
    setup({ projects: {} });
    const api = cmsRenderedLogin(22);
    const store = { projectId: 22, api, refresh: vi.fn() };
    const props = { projectId: 22, multiProjectLogin: true };

    await runGetCurrentUser(store, props);
    global.window.localStorage.setItem('openstad', JSON.stringify({}));

    await expect(runGetCurrentUser(store, props)).resolves.toEqual({});
    expect(stored()[22]?.openStadUser).toBeUndefined();
    expect(api.user.fetchMe).toHaveBeenCalledTimes(1);
  });

  test('still writes the login rendered by the cms back after a logout in another tab without multi-project login', async () => {
    setup({ projects: {} });
    const api = cmsRenderedLogin(23);
    const store = { projectId: 23, api, refresh: vi.fn() };
    const props = { projectId: 23 };

    await runGetCurrentUser(store, props);
    global.window.localStorage.setItem('openstad', JSON.stringify({}));

    await expect(runGetCurrentUser(store, props)).resolves.toEqual({
      id: 12,
      role: 'member',
    });
    expect(stored()[23].openStadUser.jwt).toBe('jwt-cms');
    expect(api.user.fetchMe).toHaveBeenCalledTimes(2);
  });

  test('openstadlogout clears every project with multi-project login', async () => {
    setup({
      search: '?openstadlogout=true',
      projects: {
        6: { openStadUser: { jwt: 'jwt-6' } },
        7: { openStadUser: { jwt: 'jwt-7' } },
      },
    });
    const api = { currentUserJWT: 'jwt-6', user: { fetchMe: vi.fn() } };

    await runGetCurrentUser(
      { projectId: 6, api, refresh: vi.fn() },
      { projectId: 6, multiProjectLogin: true }
    );

    expect(stored()).toEqual({});
  });

  test('openstadlogout reads the flag from the api config of the data store', async () => {
    setup({
      search: '?openstadlogout=true',
      projects: {
        6: { openStadUser: { jwt: 'jwt-6' } },
        7: { openStadUser: { jwt: 'jwt-7' } },
      },
    });
    const api = { currentUserJWT: 'jwt-6', user: { fetchMe: vi.fn() } };

    await runGetCurrentUser(
      { projectId: 6, api, refresh: vi.fn() },
      {
        projectId: 6,
        api: { url: 'http://api.local', multiProjectLogin: true },
      }
    );

    expect(stored()).toEqual({});
  });

  test('openstadlogout only clears its own project without multi-project login', async () => {
    setup({
      search: '?openstadlogout=true',
      projects: {
        6: { openStadUser: { jwt: 'jwt-6' } },
        7: { openStadUser: { jwt: 'jwt-7' } },
      },
    });
    const api = { currentUserJWT: 'jwt-6', user: { fetchMe: vi.fn() } };

    await runGetCurrentUser(
      { projectId: 6, api, refresh: vi.fn() },
      { projectId: 6 }
    );

    expect(stored()[6]).toEqual({});
    expect(stored()[7]).toEqual({ openStadUser: { jwt: 'jwt-7' } });
  });

  test('does not write a token back that was removed while /me was pending', async () => {
    setup({ projects: { 6: { openStadUser: { jwt: 'jwt-6' } } } });
    let resolveMe;
    const fetchMe = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveMe = resolve;
        })
    );
    const api = { currentUserJWT: null, user: { fetchMe } };

    const pending = runGetCurrentUser(
      { projectId: 6, api, refresh: vi.fn() },
      { projectId: 6, multiProjectLogin: true }
    );
    await vi.waitFor(() => expect(fetchMe).toHaveBeenCalled());
    global.window.localStorage.setItem('openstad', JSON.stringify({}));
    resolveMe({ id: 12, role: 'member' });

    await expect(pending).resolves.toEqual({});
    expect(stored()).toEqual({});
    expect(console.log).toHaveBeenCalledWith(
      '[osc-auth] token removed while fetching the user, continuing anonymous'
    );
  });

  test('keeps the token when it is still stored after /me', async () => {
    setup({ projects: { 6: { openStadUser: { jwt: 'jwt-6' } } } });
    const api = {
      currentUserJWT: null,
      apiUrl: 'http://api.local',
      user: { fetchMe: vi.fn().mockResolvedValue({ id: 12, role: 'member' }) },
    };

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6, multiProjectLogin: true }
      )
    ).resolves.toEqual({ id: 12, role: 'member' });
    expect(stored()[6].openStadUser.jwt).toBe('jwt-6');
  });

  test('a logout signal cookie from the cms clears every project with multi-project login', async () => {
    setup({
      projects: {
        6: { openStadUser: { jwt: 'jwt-6' } },
        7: { openStadUser: { jwt: 'jwt-7' } },
      },
    });
    global.document = { cookie: 'openstad_logout=1' };
    const api = { currentUserJWT: 'jwt-6', user: { fetchMe: vi.fn() } };

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6, multiProjectLogin: true }
      )
    ).resolves.toEqual({});

    expect(stored()).toEqual({});
    expect(api.user.fetchMe).not.toHaveBeenCalled();
    expect(global.document.cookie).toBe('openstad_logout=; path=/; max-age=0');
  });

  test('ignores the logout signal cookie without multi-project login', async () => {
    setup({ projects: { 6: { openStadUser: { jwt: 'jwt-6' } } } });
    global.document = { cookie: 'openstad_logout=1' };
    const api = {
      currentUserJWT: null,
      apiUrl: 'http://api.local',
      user: { fetchMe: vi.fn().mockResolvedValue({ id: 12, role: 'member' }) },
    };

    await runGetCurrentUser(
      { projectId: 6, api, refresh: vi.fn() },
      { projectId: 6 }
    );

    expect(stored()[6].openStadUser.jwt).toBe('jwt-6');
    expect(global.document.cookie).toBe('openstad_logout=1');
  });

  test('a jwt in the url does not override an earlier logout signal cookie', async () => {
    setup({
      search: '?openstadlogintoken=jwt-new&openstadprojectid=6',
      projects: { 7: { openStadUser: { jwt: 'jwt-7' } } },
    });
    global.document = { cookie: 'openstad_logout=1' };
    const api = {
      currentUserJWT: null,
      apiUrl: 'http://api.local',
      user: { fetchMe: vi.fn().mockResolvedValue({ id: 12, role: 'member' }) },
    };

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6, multiProjectLogin: true }
      )
    ).resolves.toEqual({});

    expect(api.user.fetchMe).not.toHaveBeenCalled();
    expect(stored()[6]?.openStadUser).toBeUndefined();
    expect(stored()[7]).toBeUndefined();
    expect(global.history.replaceState).toHaveBeenCalledWith(null, '', '/');
    expect(global.document.cookie).toBe('openstad_logout=; path=/; max-age=0');
  });

  test('keeps a login from the url when an old cms user is cleared during the same load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ jwt: 'jwt-from-code' }), {
            status: 200,
          })
      )
    );
    setup({
      search: `?openstadlogintoken=olc1_6_${'R'.repeat(43)}&openstadprojectid=6`,
      projects: { 6: { cmsUser: { access_token: 'old-cms-token' } } },
    });
    const api = {
      currentUserJWT: null,
      apiUrl: 'http://api.local',
      user: { fetchMe: vi.fn().mockResolvedValue({ id: 12, role: 'member' }) },
    };

    try {
      await expect(
        runGetCurrentUser(
          { projectId: 6, api, refresh: vi.fn() },
          { projectId: 6, multiProjectLogin: true }
        )
      ).resolves.toEqual({ id: 12, role: 'member' });
      expect(api.currentUserJWT).toBe('jwt-from-code');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('revokeKnownLogins', () => {
  let originalWindow;
  let originalDocument;
  let originalFetch;

  function storeLogins(projects) {
    global.window = {
      localStorage: createLocalStorage({ openstad: JSON.stringify(projects) }),
    };
  }

  beforeEach(() => {
    originalWindow = global.window;
    originalDocument = global.document;
    originalFetch = global.fetch;
    global.document = { cookie: '' };
  });

  afterEach(() => {
    global.window = originalWindow;
    global.document = originalDocument;
    global.fetch = originalFetch;
    vi.useRealTimers();
  });

  test('revokes the login of every stored project on the same api', async () => {
    const jwt6 = unexpiredJwt('6');
    const jwt7 = unexpiredJwt('7');
    storeLogins({
      6: { openStadUser: { jwt: jwt6, apiUrl: API_URL } },
      7: { openStadUser: { jwt: jwt7, apiUrl: API_URL } },
      8: {
        openStadUser: { jwt: unexpiredJwt('8'), apiUrl: 'http://other.api' },
      },
    });
    global.fetch = vi.fn().mockResolvedValue({ ok: true });

    await revokeKnownLogins({ apiUrl: API_URL });

    expect(global.fetch.mock.calls).toEqual([
      [
        `${API_URL}/auth/project/6/logout`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${jwt6}` },
          keepalive: true,
        },
      ],
      [
        `${API_URL}/auth/project/7/logout`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${jwt7}` },
          keepalive: true,
        },
      ],
    ]);
  });

  test('ignores revocations that fail', async () => {
    storeLogins({
      6: { openStadUser: { jwt: unexpiredJwt('6'), apiUrl: API_URL } },
    });
    global.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));

    await revokeKnownLogins({ apiUrl: API_URL });

    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('stops waiting for revocations after three seconds', async () => {
    vi.useFakeTimers();
    storeLogins({
      6: { openStadUser: { jwt: unexpiredJwt('6'), apiUrl: API_URL } },
    });
    global.fetch = vi.fn(() => new Promise(() => {}));
    const done = vi.fn();

    revokeKnownLogins({ apiUrl: API_URL }).then(done);
    await vi.advanceTimersByTimeAsync(2999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledTimes(1);
  });
});

describe('useCurrentUser logout', () => {
  let originalWindow;
  let originalDocument;
  let originalFetch;
  const jwt6 = unexpiredJwt('6');

  const stored = () =>
    JSON.parse(global.window.localStorage.getItem('openstad'));

  function renderWithUser(props) {
    const order = [];
    global.fetch = vi.fn(async () => {
      order.push('revoke');
      return { ok: true };
    });
    const api = {
      apiUrl: API_URL,
      user: { logout: vi.fn(() => order.push('navigate')) },
    };
    const { data } = useCurrentUser.call(
      { projectId: 6, api, refresh: vi.fn() },
      props
    );
    return { data, api, order };
  }

  beforeEach(() => {
    originalWindow = global.window;
    originalDocument = global.document;
    originalFetch = global.fetch;
    global.window = {
      location: { search: '', href: 'https://example.com/' },
      localStorage: createLocalStorage({
        openstad: JSON.stringify({
          6: { openStadUser: { jwt: jwt6, apiUrl: API_URL } },
        }),
      }),
    };
    global.document = { cookie: '' };
    swrData = { id: 12 };
  });

  afterEach(() => {
    global.window = originalWindow;
    global.document = originalDocument;
    global.fetch = originalFetch;
    swrData = undefined;
  });

  test('revokes the stored logins before clearing storage and navigating with multi-project login', async () => {
    const { data, api, order } = renderWithUser({
      projectId: 6,
      multiProjectLogin: true,
    });

    await data.logout({ url: 'https://example.com/after' });

    expect(global.fetch).toHaveBeenCalledWith(
      `${API_URL}/auth/project/6/logout`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt6}` },
        keepalive: true,
      }
    );
    expect(order).toEqual(['revoke', 'navigate']);
    expect(api.user.logout).toHaveBeenCalledWith({
      url: 'https://example.com/after',
    });
    expect(stored()).toEqual({});
  });

  test('logs out without revoking without multi-project login', async () => {
    const { data, api } = renderWithUser({ projectId: 6 });

    await data.logout({ url: 'https://example.com/after' });

    expect(global.fetch).not.toHaveBeenCalled();
    expect(api.user.logout).toHaveBeenCalledWith({
      url: 'https://example.com/after',
    });
    expect(stored()).toEqual({});
  });
});

describe('useCurrentUser with a login code in the url', () => {
  const codeFor = (projectId, fill = 'P') =>
    `olc1_${projectId}_${fill.repeat(43)}`;
  let originalWindow;
  let originalDocument;
  let originalHistory;
  let fetchMock;

  const stored = () =>
    JSON.parse(global.window.localStorage.getItem('openstad') || '{}');

  function setup({ search = '', projects = {} }) {
    global.history = { state: null, replaceState: vi.fn() };
    global.window = {
      location: {
        search,
        href: `https://example.com/page${search}`,
        pathname: '/page',
        hash: '',
      },
      history: global.history,
      localStorage: createLocalStorage({ openstad: JSON.stringify(projects) }),
    };
  }

  function apiFor() {
    const api = {
      currentUserJWT: null,
      apiUrl: API_URL,
      user: {
        fetchMe: vi.fn(async () => {
          api.jwtSeenByMe = api.currentUserJWT;
          return { id: 12, role: 'member' };
        }),
      },
    };
    return api;
  }

  const exchangeCalls = () =>
    fetchMock.mock.calls.filter(([url]) => url.endsWith('/login-code'));

  beforeEach(() => {
    originalWindow = global.window;
    originalDocument = global.document;
    originalHistory = global.history;
    global.document = { cookie: '' };
    fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ jwt: 'jwt-from-code' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    global.window = originalWindow;
    global.document = originalDocument;
    global.history = originalHistory;
    delete global.globalOpenStadUser;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('exchanges the code, stores the jwt and removes the code from the url', async () => {
    setup({ search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6` });
    const api = apiFor();

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({ id: 12, role: 'member' });

    expect(exchangeCalls()).toHaveLength(1);
    expect(exchangeCalls()[0][0]).toBe(`${API_URL}/auth/project/6/login-code`);
    expect(api.jwtSeenByMe).toBe('jwt-from-code');
    expect(stored()[6].openStadUser.jwt).toBe('jwt-from-code');
    expect(global.history.replaceState).toHaveBeenCalledWith(null, '', '/page');
  });

  test('three widgets of the project share one exchange', async () => {
    setup({ search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6` });
    const api = apiFor();

    const results = await Promise.all(
      [1, 2, 3].map(() =>
        runGetCurrentUser(
          { projectId: 6, api, refresh: vi.fn() },
          { projectId: 6 }
        )
      )
    );

    expect(exchangeCalls()).toHaveLength(1);
    results.forEach((result) =>
      expect(result).toEqual({ id: 12, role: 'member' })
    );
  });

  test('keeps the stored login of the project when the code is refused', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: 'invalid_code' }), { status: 400 })
    );
    setup({
      search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6`,
      projects: { 6: { openStadUser: { jwt: 'jwt-stored' } } },
    });
    const api = apiFor();

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({ id: 12, role: 'member' });

    expect(api.jwtSeenByMe).toBe('jwt-stored');
    expect(global.history.replaceState).toHaveBeenCalledWith(null, '', '/page');
  });

  test('continues anonymously when the code is refused and nothing is stored', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 400 }));
    setup({ search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6` });
    const api = apiFor();

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({});
    expect(api.user.fetchMe).not.toHaveBeenCalled();
  });

  test('leaves the code of another project in the url', async () => {
    setup({
      search: `?openstadlogintoken=${codeFor(7)}&openstadprojectid=7`,
      projects: { 6: { openStadUser: { jwt: 'jwt-stored' } } },
    });
    const api = apiFor();

    await runGetCurrentUser(
      { projectId: 6, api, refresh: vi.fn() },
      { projectId: 6 }
    );

    expect(exchangeCalls()).toHaveLength(0);
    expect(global.history.replaceState).not.toHaveBeenCalled();
    expect(api.jwtSeenByMe).toBe('jwt-stored');
  });

  test('applies expireOnClose from the exchange', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ jwt: 'jwt-from-code', expireOnClose: true }),
        { status: 200 }
      )
    );
    setup({ search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6` });
    vi.stubGlobal('location', { protocol: 'https:' });

    await runGetCurrentUser(
      { projectId: 6, api: apiFor(), refresh: vi.fn() },
      { projectId: 6 }
    );

    expect(stored()[6].expireOnClose).toBe(true);
    expect(global.document.cookie).toContain('openstad_active=1');
  });

  test('a fresh code wins over an expired expireOnClose session', async () => {
    setup({
      search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6`,
      projects: {
        6: { openStadUser: { jwt: 'jwt-old' }, expireOnClose: true },
      },
    });
    const api = apiFor();

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({ id: 12, role: 'member' });

    expect(api.jwtSeenByMe).toBe('jwt-from-code');
  });

  test('an expired expireOnClose session without a fresh login still ends', async () => {
    setup({
      projects: {
        6: { openStadUser: { jwt: 'jwt-old' }, expireOnClose: true },
      },
    });
    const api = apiFor();

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({});
    expect(api.user.fetchMe).not.toHaveBeenCalled();
    expect(stored()[6].openStadUser).toBeUndefined();
  });

  test('a fresh code wins over an earlier logout signal cookie', async () => {
    setup({
      search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6`,
      projects: { 7: { openStadUser: { jwt: 'jwt-7' } } },
    });
    global.document = { cookie: 'openstad_logout=1' };

    await expect(
      runGetCurrentUser(
        { projectId: 6, api: apiFor(), refresh: vi.fn() },
        { projectId: 6, multiProjectLogin: true }
      )
    ).resolves.toEqual({ id: 12, role: 'member' });
    expect(global.document.cookie).toBe('openstad_logout=; path=/; max-age=0');
    expect(stored()[6].openStadUser.jwt).toBe('jwt-from-code');
    expect(stored()[7]).toBeUndefined();
  });

  test('a refused code after a cms logout keeps every project logged out', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 400 }));
    setup({
      search: `?openstadlogintoken=${codeFor(6)}&openstadprojectid=6`,
      projects: {
        6: { openStadUser: { jwt: 'jwt-6-before-logout' } },
        7: { openStadUser: { jwt: 'jwt-7-before-logout' } },
      },
    });
    global.document = { cookie: 'openstad_logout=1' };
    const api = apiFor();

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6, multiProjectLogin: true }
      )
    ).resolves.toEqual({});
    expect(api.user.fetchMe).not.toHaveBeenCalled();
    expect(stored()[6]?.openStadUser).toBeUndefined();
    expect(stored()[7]).toBeUndefined();
    expect(global.document.cookie).toBe('openstad_logout=; path=/; max-age=0');
  });

  test('ignores a jwt in the url, removes it and keeps the stored login', async () => {
    setup({
      search: '?foo=bar&openstadlogintoken=jwt-in-url&openstadprojectid=6',
      projects: { 6: { openStadUser: { jwt: 'jwt-stored' } } },
    });
    const api = apiFor();

    await runGetCurrentUser(
      { projectId: 6, api, refresh: vi.fn() },
      { projectId: 6 }
    );

    expect(exchangeCalls()).toHaveLength(0);
    expect(api.jwtSeenByMe).toBe('jwt-stored');
    expect(stored()[6].openStadUser.jwt).toBe('jwt-stored');
    expect(global.history.replaceState).toHaveBeenCalledWith(
      null,
      '',
      '/page?foo=bar'
    );
    const logged = console.log.mock.calls.map((call) => call.join(' '));
    expect(logged.some((line) => line.includes('not a login code'))).toBe(true);
  });

  test('stays anonymous with only a jwt in the url', async () => {
    setup({ search: '?openstadlogintoken=jwt-in-url&openstadprojectid=6' });
    const api = apiFor();

    await expect(
      runGetCurrentUser(
        { projectId: 6, api, refresh: vi.fn() },
        { projectId: 6 }
      )
    ).resolves.toEqual({});
    expect(api.user.fetchMe).not.toHaveBeenCalled();
    expect(stored()[6]?.openStadUser).toBeUndefined();
  });
});
