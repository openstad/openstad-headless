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

describe('e-mail login link', () => {
  const requestLink = (clientId, i, ip = base.ip) => ({
    ip,
    client: client(clientId),
    body: { email: `rand${i}@x.nl` },
  });
  const confirmLink = (clientId) => ({
    ...base,
    client: client(clientId),
    body: {},
  });

  it('blocks the 51st confirmation from one ip|client', async () => {
    const blockedAt = await firstBlock(bruteForce.urlAuthenticate, 60, () =>
      confirmLink(89)
    );
    expect(blockedAt).toBe(51);
  });

  it('requesting links does not use up the budget for confirming them', async () => {
    for (let i = 1; i <= 50; i++) {
      await isBlocked(bruteForce.urlLoginByEmail, requestLink(88, i));
    }
    expect(await isBlocked(bruteForce.urlAuthenticate, confirmLink(88))).toBe(
      false
    );
  });

  it('confirming links does not use up the budget for requesting them', async () => {
    for (let i = 1; i <= 50; i++) {
      await isBlocked(bruteForce.urlAuthenticate, confirmLink(87));
    }
    expect(
      await isBlocked(bruteForce.urlLoginByEmail, requestLink(87, 1))
    ).toBe(false);
  });

  it('another ip has its own budget for requesting links', async () => {
    for (let i = 1; i <= 50; i++) {
      await isBlocked(bruteForce.urlLoginByEmail, requestLink(86, i));
    }
    expect(
      await isBlocked(
        bruteForce.urlLoginByEmail,
        requestLink(86, 51, '9.9.9.9')
      )
    ).toBe(false);
  });
});

describe('SMS and e-mail sending routes', () => {
  it('blocks the 6th SMS request from one ip|client', async () => {
    const blockedAt = await firstBlock(bruteForce.phoneByNumber, 10, (i) => ({
      ...base,
      client: client(96),
      body: { phoneNumber: `0612345${String(i).padStart(3, '0')}` },
    }));
    expect(blockedAt).toBe(6);
  });

  it('format variants of one number share a bucket', async () => {
    const variants = [
      '0612345678',
      '06 1234 5678',
      '06-12345678',
      '+31612345678',
      '0031612345678',
      '06 12 34 56 78',
    ];
    const blockedAt = await firstBlock(bruteForce.phoneByNumber, 6, (i) => ({
      ...base,
      ip: '5.6.7.8',
      client: client(95),
      body: { phoneNumber: variants[i - 1] },
    }));
    expect(blockedAt).toBe(6);
  });

  it('does not share its ip|client bucket with the code routes', async () => {
    for (let i = 0; i < 5; i++) {
      await isBlocked(bruteForce.user, {
        ...base,
        client: client(94),
        body: {},
      });
    }
    expect(
      await isBlocked(bruteForce.phoneByNumber, {
        ...base,
        client: client(94),
        body: { phoneNumber: '0612345678' },
      })
    ).toBe(false);
  });
});
