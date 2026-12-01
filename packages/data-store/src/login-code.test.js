import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  exchangeLoginCode,
  loginCodeProjectId,
  stripLoginTokenFromUrl,
} from './login-code';

const apiUrl = 'http://api.local';
const codeFor = (projectId, fill = 'L') =>
  `olc1_${projectId}_${fill.repeat(43)}`;

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('loginCodeProjectId', () => {
  test('returns the project id of a login code', () => {
    expect(loginCodeProjectId(codeFor(2))).toBe('2');
    expect(loginCodeProjectId(codeFor(1234))).toBe('1234');
  });

  test.each([
    null,
    '',
    'jwt-x',
    'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.c2ln',
    `olc1_0_${'L'.repeat(43)}`,
    `olc1_2_${'L'.repeat(42)}`,
  ])('returns null for %j', (value) => {
    expect(loginCodeProjectId(value)).toBeNull();
  });
});

describe('exchangeLoginCode', () => {
  let win;
  let fetchMock;

  beforeEach(() => {
    win = {};
    fetchMock = vi.fn(async () =>
      jsonResponse(200, { jwt: 'session.jwt', expireOnClose: true })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const exchange = (code = codeFor(2), overrides = {}) =>
    exchangeLoginCode({
      apiUrl,
      projectId: 2,
      code,
      win,
      retryDelayMs: 0,
      ...overrides,
    });

  test('posts the code without credentials or an authorization header', async () => {
    const result = await exchange();

    expect(result).toEqual({ jwt: 'session.jwt', expireOnClose: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.local/auth/project/2/login-code');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ code: codeFor(2) });
  });

  test('shares one exchange between all widgets on the page', async () => {
    const results = await Promise.all([exchange(), exchange(), exchange()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.map((result) => result.jwt)).toEqual([
      'session.jwt',
      'session.jwt',
      'session.jwt',
    ]);
  });

  test('keeps sharing the result after the exchange settled', async () => {
    await exchange();
    await exchange();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('starts a separate exchange for another code', async () => {
    await exchange(codeFor(2, 'L'));
    await exchange(codeFor(2, 'M'));

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('stores the shared exchange on the page synchronously', () => {
    exchange();

    expect(Object.keys(win.__openstadLoginCodeExchangesV1)).toEqual([
      `2:${codeFor(2)}`,
    ]);
  });

  test('returns null for a refused code without retrying', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { status: 'invalid_code' }));

    await expect(exchange()).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test.each([404, 502, 503])('retries once after a %i', async (status) => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(status, {}))
      .mockResolvedValueOnce(jsonResponse(200, { jwt: 'session.jwt' }));

    await expect(exchange()).resolves.toEqual({
      jwt: 'session.jwt',
      expireOnClose: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('retries once after a network error', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse(200, { jwt: 'session.jwt' }));

    await expect(exchange()).resolves.toMatchObject({ jwt: 'session.jwt' });
  });

  test('returns null when the api stays unavailable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(exchange()).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('returns null for an answer without a jwt', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await expect(exchange()).resolves.toBeNull();
  });

  test('keeps waiting for an answer that takes 10 seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      fetchMock.mockImplementation(
        (url, init) =>
          new Promise((resolve, reject) => {
            init.signal.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError'))
            );
            setTimeout(
              () => resolve(jsonResponse(200, { jwt: 'session.jwt' })),
              10000
            );
          })
      );

      const pending = exchange(codeFor(2, 'S'));
      await vi.advanceTimersByTimeAsync(15000);

      await expect(pending).resolves.toMatchObject({ jwt: 'session.jwt' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('never logs the code or the jwt', async () => {
    await exchange();
    fetchMock.mockResolvedValue(jsonResponse(400, {}));
    await exchange(codeFor(2, 'M'));

    const logged = console.log.mock.calls
      .map((call) => call.join(' '))
      .join('\n');
    expect(logged).not.toContain('LLLL');
    expect(logged).not.toContain('MMMM');
    expect(logged).not.toContain('session.jwt');
  });
});

describe('stripLoginTokenFromUrl', () => {
  const code = codeFor(2);
  const history = () => ({ state: { page: 1 }, replaceState: vi.fn() });
  const location = (search, hash = '') => ({
    href: `https://site.example.com/page${search}${hash}`,
  });

  test.each([
    [
      'first',
      `?openstadlogintoken=${code}&openstadprojectid=2&foo=bar`,
      '/page?foo=bar',
    ],
    [
      'in the middle',
      `?foo=bar&openstadlogintoken=${code}&openstadprojectid=2&baz=1`,
      '/page?foo=bar&baz=1',
    ],
    [
      'last',
      `?foo=bar&openstadlogintoken=${code}&openstadprojectid=2`,
      '/page?foo=bar',
    ],
    ['alone', `?openstadlogintoken=${code}&openstadprojectid=2`, '/page'],
  ])('removes the code when it is %s', (label, search, expected) => {
    const h = history();

    stripLoginTokenFromUrl({
      token: code,
      location: location(search),
      history: h,
    });

    expect(h.replaceState).toHaveBeenCalledWith({ page: 1 }, '', expected);
  });

  test('keeps the hash and expireOnClose', () => {
    const h = history();

    stripLoginTokenFromUrl({
      token: code,
      location: location(
        `?openstadlogintoken=${code}&openstadprojectid=2&expireOnClose=1`,
        '#section'
      ),
      history: h,
    });

    expect(h.replaceState).toHaveBeenCalledWith(
      { page: 1 },
      '',
      '/page?expireOnClose=1#section'
    );
  });

  test('leaves the url alone when it no longer holds this code', () => {
    const h = history();

    stripLoginTokenFromUrl({
      token: code,
      location: location('?foo=bar'),
      history: h,
    });
    stripLoginTokenFromUrl({
      token: code,
      location: location(`?openstadlogintoken=${codeFor(2, 'M')}`),
      history: h,
    });

    expect(h.replaceState).not.toHaveBeenCalled();
  });
});

describe('exchangeLoginCode against an api that does not answer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('gives up after a timeout per attempt', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchMock = vi.fn(
      (url, init) =>
        new Promise((_, reject) => {
          if (!init.signal) return;
          init.signal.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError'))
          );
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await exchangeLoginCode({
      apiUrl,
      projectId: 2,
      code: codeFor(2, 'Q'),
      win: {},
      retryDelayMs: 0,
      timeoutMs: 20,
    });

    expect(result).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('the code format matches the shared parser in packages/lib', () => {
  const require = createRequire(import.meta.url);
  const { parseLoginCode } = require('../../lib/login-code');

  test.each([
    codeFor(2),
    codeFor(1234567890),
    `olc1_${'-_aZ09'.repeat(7)}a`,
    `olc1_2_${'-_aZ09'.repeat(7)}a`,
    `olc1_0_${'L'.repeat(43)}`,
    `olc1_02_${'L'.repeat(43)}`,
    `olc1_12345678901_${'L'.repeat(43)}`,
    `olc1_2_${'L'.repeat(42)}`,
    `olc1_2_${'L'.repeat(44)}`,
    `olc1_2_${'L'.repeat(42)}+`,
    `olc2_2_${'L'.repeat(43)}`,
    ` ${codeFor(2)}`,
    'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.c2ln',
    '',
  ])('both parsers agree on %j', (value) => {
    const shared = parseLoginCode(value);
    expect(loginCodeProjectId(value)).toBe(
      shared ? String(shared.projectId) : null
    );
  });
});
