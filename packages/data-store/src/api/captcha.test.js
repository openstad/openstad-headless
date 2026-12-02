import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { postWithCaptcha, solveCaptcha } from './captcha';

const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');

function challengeFor(number) {
  const salt = 'abc123?expires=9999999999';
  return {
    algorithm: 'SHA-256',
    challenge: sha256(salt + number),
    maxnumber: 5000,
    salt,
    signature: 'sig',
  };
}

const decode = (payload) =>
  JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));

describe('solveCaptcha', () => {
  it('finds the number and returns an ALTCHA payload', async () => {
    const payload = decode(await solveCaptcha(challengeFor(1234)));
    expect(payload).toEqual({
      algorithm: 'SHA-256',
      challenge: challengeFor(1234).challenge,
      number: 1234,
      salt: 'abc123?expires=9999999999',
      signature: 'sig',
    });
  });

  it('refuses an unknown algorithm', async () => {
    await expect(
      solveCaptcha({ ...challengeFor(1), algorithm: 'MD5' })
    ).rejects.toThrow();
  });
});

describe('postWithCaptcha', () => {
  it('posts once when no check is asked', async () => {
    const api = {
      fetchWithStatus: vi.fn(async () => ({ status: 200, data: { id: 1 } })),
      fetch: vi.fn(),
    };
    expect(await postWithCaptcha(api, '/c', { description: 'x' })).toEqual({
      id: 1,
    });
    expect(api.fetch).not.toHaveBeenCalled();
  });

  it('solves the challenge and posts again with the answer', async () => {
    const api = {
      fetchWithStatus: vi.fn(async () => ({
        status: 428,
        data: { captcha: challengeFor(42) },
      })),
      fetch: vi.fn(async () => ({ id: 2 })),
    };
    expect(await postWithCaptcha(api, '/c', { description: 'x' })).toEqual({
      id: 2,
    });
    const body = JSON.parse(api.fetch.mock.calls[0][1].body);
    expect(body.description).toBe('x');
    expect(decode(body.altcha).number).toBe(42);
  });
});
