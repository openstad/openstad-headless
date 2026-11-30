import { describe, expect, it, vi } from 'vitest';

import { resolveLoginHandoff } from './login-handoff';

const apiUrl = 'http://api.internal';
const code = `olc1_1_${'E'.repeat(43)}`;
const legacyJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.c2lnbmF0dXJl';

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const resolve = (
  value: string,
  fetchImpl: typeof fetch,
  overrides: { timeoutMs?: number } = {}
) =>
  resolveLoginHandoff({
    value,
    apiUrl,
    fetchImpl,
    retryDelayMs: 0,
    ...overrides,
  });

describe('resolveLoginHandoff', () => {
  it('exchanges a login code for the admin project at the api', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { jwt: 'session.jwt' }));

    const result = await resolve(code, fetchImpl);

    expect(result).toEqual({ ok: true, jwt: 'session.jwt' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('http://api.internal/auth/project/1/login-code');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ code });
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('does not exchange a code of another project', async () => {
    const fetchImpl = vi.fn();

    const result = await resolve(`olc1_2_${'E'.repeat(43)}`, fetchImpl);

    expect(result).toEqual({ ok: false, reason: 'foreign_project' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([legacyJwt, 'abc', '[[jwt]]', `olc1_1_${'E'.repeat(42)}`])(
    'refuses the non-code value %j without calling the api',
    async (value) => {
      const fetchImpl = vi.fn();

      const result = await resolve(value, fetchImpl);

      expect(result).toEqual({ ok: false, reason: 'not_a_login_code' });
      expect(fetchImpl).not.toHaveBeenCalled();
    }
  );

  it('does not retry a refused code', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(400, { status: 'invalid_code' }));

    const result = await resolve(code, fetchImpl);

    expect(result).toEqual({ ok: false, reason: 'refused' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([404, 502, 503])(
    'retries once after a %i and uses the second answer',
    async (status) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(status, {}))
        .mockResolvedValueOnce(jsonResponse(200, { jwt: 'session.jwt' }));

      const result = await resolve(code, fetchImpl);

      expect(result).toEqual({ ok: true, jwt: 'session.jwt' });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    }
  );

  it('retries once after a network error', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse(200, { jwt: 'session.jwt' }));

    const result = await resolve(code, fetchImpl);

    expect(result).toEqual({ ok: true, jwt: 'session.jwt' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('gives up after the retry', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(503, {}));

    const result = await resolve(code, fetchImpl);

    expect(result).toEqual({ ok: false, reason: 'unavailable' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('stops waiting for an api that does not answer', async () => {
    const fetchImpl = vi.fn(
      (url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('timed out', 'TimeoutError'))
          );
        })
    );

    const result = await resolve(code, fetchImpl as typeof fetch, {
      timeoutMs: 20,
    });

    expect(result).toEqual({ ok: false, reason: 'unavailable' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not retry another server error', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(500, {}));

    const result = await resolve(code, fetchImpl);

    expect(result).toEqual({ ok: false, reason: 'http_500' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses an answer without a jwt', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {}));

    const result = await resolve(code, fetchImpl);

    expect(result).toEqual({ ok: false, reason: 'invalid_response' });
  });
});
