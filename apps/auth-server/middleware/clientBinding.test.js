import { afterEach, describe, expect, test, vi } from 'vitest';

// utils.js reads signing keys at load time; provide dummies so no cert files are needed
process.env.PRIVATE_KEY_BASE64 ||= Buffer.from('test').toString('base64');
process.env.PUBLIC_KEY_BASE64 ||= Buffer.from('test').toString('base64');

const passport = require('passport');
const memoryStorage = require('../memoryStorage');
const validate = require('../validate');
require('../auth');
const clientMw = require('./client');
const oauth2 = require('../controllers/oauth/oauth2');

const clientA = { id: 5, clientId: 'client-a' };
const clientB = { id: 7, clientId: 'client-b' };

const run = (mw, req) =>
  new Promise((resolve) => {
    const res = {
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        resolve({ next: false, status: this.statusCode, body });
      },
    };
    mw(req, res, (err) => resolve({ next: true, err }));
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('bearer strategy', () => {
  test('exposes the client the access token was issued for', async () => {
    const user = { id: 1 };
    vi.spyOn(memoryStorage.accessTokens, 'find').mockResolvedValue({
      userID: 1,
      clientID: clientA.id,
    });
    vi.spyOn(validate, 'token').mockResolvedValue(user);

    const strategy = passport._strategy('bearer');
    const result = await new Promise((resolve) =>
      strategy._verify('token', (err, u, info) => resolve({ err, u, info }))
    );

    expect(result.u).toBe(user);
    expect(result.info).toEqual({ scope: '*', clientID: clientA.id });
  });
});

describe('checkIfAccessTokenBelongToCurrentClient', () => {
  const mw = clientMw.checkIfAccessTokenBelongToCurrentClient;

  test('accepts a token issued for the requesting client', async () => {
    const result = await run(mw, {
      client: clientA,
      authInfo: { clientID: clientA.id },
    });
    expect(result).toEqual({ next: true, err: undefined });
  });

  test('rejects a token issued for another client', async () => {
    const result = await run(mw, {
      client: clientB,
      authInfo: { clientID: clientA.id },
    });
    expect(result.next).toBe(false);
    expect(result.status).toBe(401);
  });

  test('rejects when the token client is unknown', async () => {
    const result = await run(mw, { client: clientB, authInfo: {} });
    expect(result.next).toBe(false);
    expect(result.status).toBe(401);
  });
});

describe('checkOAuthClientMatchesCurrentClient', () => {
  const mw = clientMw.checkOAuthClientMatchesCurrentClient;

  test('accepts when client_id matches the resolved client', async () => {
    const result = await run(mw, {
      client: clientA,
      query: { client_id: 'client-a' },
    });
    expect(result.next).toBe(true);
  });

  test('accepts when client_id is absent', async () => {
    const result = await run(mw, { client: clientA, query: {} });
    expect(result.next).toBe(true);
  });

  test('rejects when clientId and client_id refer to different clients', async () => {
    const result = await run(mw, {
      client: clientA,
      query: { clientId: 'client-a', client_id: 'client-b' },
    });
    expect(result.next).toBe(false);
    expect(result.status).toBe(400);
  });

  test('rejects a client_id given multiple times', async () => {
    const result = await run(mw, {
      client: clientA,
      query: { client_id: ['client-a', 'client-b'] },
    });
    expect(result.next).toBe(false);
  });
});

describe('oauth2 decision', () => {
  const mw = oauth2.ensureTransactionClientMatchesCurrentClient;

  test('decision chain checks the transaction client before issuing', () => {
    expect(oauth2.decision).toContain(mw);
    expect(oauth2.decision.indexOf(mw)).toBe(oauth2.decision.length - 2);
  });

  test('accepts when the transaction client is the current client', async () => {
    const result = await run(mw, {
      client: clientA,
      oauth2: { client: { id: clientA.id } },
    });
    expect(result.next).toBe(true);
  });

  test('rejects when the transaction belongs to another client', async () => {
    const result = await run(mw, {
      client: clientA,
      oauth2: { client: { id: clientB.id } },
    });
    expect(result.next).toBe(false);
    expect(result.status).toBe(400);
  });
});
