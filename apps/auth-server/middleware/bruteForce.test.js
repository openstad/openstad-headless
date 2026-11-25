import { describe, expect, it } from 'vitest';

const bruteForce = require('./bruteForce');
const { bruteKeyFor } = bruteForce;

const base = { ip: '1.2.3.4' };
const client = (id) => ({ id, clientId: 'x', config: {} });

// Runs a request through a middleware chain; resolves true when it was blocked.
const isBlocked = async (chain, req) => {
  req.flash = () => {};
  const res = { redirect() {}, set() {}, setHeader() {}, getHeader() {} };
  for (const mw of chain) {
    const passed = await new Promise((resolve, reject) => {
      mw(req, res, (err) => (err ? reject(err) : resolve(true)));
      setTimeout(() => resolve(false), 20);
    });
    if (!passed) return true;
  }
  return false;
};

const firstBlock = async (chain, max, makeReq) => {
  for (let i = 1; i <= max; i++) {
    if (await isBlocked(chain, makeReq(i))) return i;
  }
  return 0;
};

describe('bruteKeyFor', () => {
  it('does not depend on the session id', () => {
    const req = { ...base, client: { id: 1 }, body: { email: 'a@b.nl' } };
    expect(bruteKeyFor({ ...req, session: { id: 'x' } }, 'email')).toBe(
      bruteKeyFor({ ...req, session: { id: 'y' } }, 'email')
    );
  });

  it('ignores body fields unless a field is requested', () => {
    const key = (email) =>
      bruteKeyFor({ ...base, client: { id: 1 }, body: { email } });
    expect(key('a@b.nl')).toBe(key('c@d.nl'));
  });

  it('normalises the requested identifier', () => {
    const key = (email) =>
      bruteKeyFor({ ...base, client: { id: 1 }, body: { email } }, 'email');
    expect(key(' A@B.nl ')).toBe(key('a@b.nl'));
    expect(key('a@b.nl')).not.toBe(key('c@d.nl'));
  });
});

describe('limiters', () => {
  it('code routes: rotating body.email stays in one bucket', async () => {
    const blockedAt = await firstBlock(bruteForce.user, 60, (i) => ({
      ...base,
      client: client(99),
      body: { email: `rand${i}@x.nl` },
    }));
    expect(blockedAt).toBe(51);
  });

  it('identifier routes: rotating the identifier hits the ip|client limiter', async () => {
    const blockedAt = await firstBlock(bruteForce.urlLoginByEmail, 60, (i) => ({
      ...base,
      client: client(98),
      body: { email: `rand${i}@x.nl` },
    }));
    expect(blockedAt).toBe(51);
  });

  it('identifier routes: repeated attempts on one address are limited', async () => {
    const blockedAt = await firstBlock(bruteForce.urlLoginByEmail, 10, () => ({
      ...base,
      client: client(97),
      body: { email: 'same@x.nl' },
    }));
    expect(blockedAt).toBe(6);
  });
});
