import { describe, expect, test, vi } from 'vitest';

const { exchangeLoginCode, parseLoginCode } = require('./login-code');

const code = `olc1_2_${'F'.repeat(43)}`;

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const exchange = (fetchImpl, overrides = {}) =>
  exchangeLoginCode({
    apiUrl: 'http://api.internal',
    projectId: 2,
    code,
    fetchImpl,
    retryDelayMs: 0,
    ...overrides,
  });

describe('parseLoginCode', () => {
  test('returns the project id of a well formed code', () => {
    expect(parseLoginCode(code)).toEqual({ projectId: 2 });
    expect(parseLoginCode(`olc1_1234567890_${'-_aZ09'.repeat(7)}a`)).toEqual({
      projectId: 1234567890,
    });
  });

  test.each([
    ['undefined', undefined],
    ['a number', 2],
    ['an array', [code]],
    ['an empty string', ''],
    ['a jwt', 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.c2lnbmF0dXJl'],
    ['another version', `olc2_2_${'F'.repeat(43)}`],
    ['project id 0', `olc1_0_${'F'.repeat(43)}`],
    ['a leading zero', `olc1_02_${'F'.repeat(43)}`],
    ['an eleven digit project id', `olc1_12345678901_${'F'.repeat(43)}`],
    ['42 random characters', `olc1_2_${'F'.repeat(42)}`],
    ['44 random characters', `olc1_2_${'F'.repeat(44)}`],
    ['a character outside base64url', `olc1_2_${'F'.repeat(42)}+`],
    ['surrounding whitespace', ` ${code}`],
  ])('rejects %s', (label, value) => {
    expect(parseLoginCode(value)).toBeNull();
  });
});

describe('exchangeLoginCode', () => {
  test('posts the code to the login-code route of the project', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(200, { jwt: 'session.jwt', expireOnClose: true })
      );

    const result = await exchange(fetchImpl);

    expect(result).toEqual({
      ok: true,
      jwt: 'session.jwt',
      expireOnClose: true,
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('http://api.internal/auth/project/2/login-code');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ code });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  test('reports expireOnClose as false unless the api says true', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { jwt: 'session.jwt' }));

    await expect(exchange(fetchImpl)).resolves.toEqual({
      ok: true,
      jwt: 'session.jwt',
      expireOnClose: false,
    });
  });

  test('does not retry a refused code', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(400, { status: 'invalid_code' }));

    await expect(exchange(fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'refused',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test.each([404, 502, 503])('retries once after a %i', async (status) => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(status, {}))
      .mockResolvedValueOnce(jsonResponse(200, { jwt: 'session.jwt' }));

    const result = await exchange(fetchImpl);

    expect(result.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test('retries once after a network error', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse(200, { jwt: 'session.jwt' }));

    const result = await exchange(fetchImpl);

    expect(result.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test('waits before the retry', async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(503, {}))
        .mockResolvedValueOnce(jsonResponse(200, { jwt: 'session.jwt' }));

      const pending = exchange(fetchImpl, { retryDelayMs: 500 });
      await vi.advanceTimersByTimeAsync(499);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(pending).resolves.toMatchObject({ ok: true });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test('gives up after the retry', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(502, {}));

    await expect(exchange(fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test('stops waiting for an api that does not answer', async () => {
    const fetchImpl = vi.fn(
      (url, init) =>
        new Promise((_, reject) => {
          init.signal.addEventListener('abort', () =>
            reject(new DOMException('timed out', 'TimeoutError'))
          );
        })
    );

    await expect(exchange(fetchImpl, { timeoutMs: 20 })).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test('waits 15 seconds for an answer by default', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { jwt: 'session.jwt' }));

    await exchangeLoginCode({
      apiUrl: 'http://api.internal',
      projectId: 2,
      code,
      fetchImpl,
    });

    expect(timeout).toHaveBeenCalledWith(15000);
    timeout.mockRestore();
  });

  test('does not retry another server error', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(500, {}));

    await expect(exchange(fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'http_500',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['without a jwt', jsonResponse(200, {})],
    ['with an empty jwt', jsonResponse(200, { jwt: '' })],
    ['with a non-string jwt', jsonResponse(200, { jwt: 12 })],
    ['that is not json', new Response('ok', { status: 200 })],
  ])('refuses an answer %s', async (label, response) => {
    const fetchImpl = vi.fn().mockResolvedValue(response);

    await expect(exchange(fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'invalid_response',
    });
  });
});
