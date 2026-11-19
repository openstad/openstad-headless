import { afterEach, beforeEach, describe, expect, test } from 'vitest';

const passport = require('passport');
const db = require('../../db');
const clientAuth = require('../../utils/clientAuth');
const authCode = require('./code');

const req = { body: { unique_code: 'secret' }, query: {}, client: { id: 1 } };
const user = { id: 7 };

let originalUniqueCode;
let originalUserRole;
let originalAuthenticate;
let originalInitializeClientAuth;
let originalSaveSession;
let destroyed;
let destroyedCount;

beforeEach(() => {
  originalUniqueCode = db.UniqueCode;
  originalUserRole = db.UserRole;
  originalAuthenticate = passport.authenticate;
  originalInitializeClientAuth = clientAuth.initializeClientAuth;
  originalSaveSession = clientAuth.saveSession;
  destroyed = [];
  destroyedCount = 1;
  db.UniqueCode = {
    destroy: (options) => {
      destroyed.push(options.where);
      return Promise.resolve(destroyedCount);
    },
  };
});

afterEach(() => {
  db.UniqueCode = originalUniqueCode;
  db.UserRole = originalUserRole;
  passport.authenticate = originalAuthenticate;
  clientAuth.initializeClientAuth = originalInitializeClientAuth;
  clientAuth.saveSession = originalSaveSession;
});

describe('code.consumePrivilegedCode', () => {
  test.each(['admin', 'moderator', 'editor'])(
    'removes the code after a %s logs in with it',
    async (name) => {
      const consumed = await authCode.consumePrivilegedCode(req, user, {
        role: { name },
      });
      expect(consumed).toBe(true);
      expect(destroyed).toEqual([{ code: 'secret', userId: 7 }]);
    }
  );

  test('reports a code that a concurrent login already consumed', async () => {
    destroyedCount = 0;
    const consumed = await authCode.consumePrivilegedCode(req, user, {
      role: { name: 'admin' },
    });
    expect(consumed).toBe(false);
  });

  test('keeps the code of a regular member', async () => {
    const consumed = await authCode.consumePrivilegedCode(req, user, {
      role: { name: 'member' },
    });
    expect(consumed).toBe(true);
    expect(destroyed).toEqual([]);
  });
});

describe('code.postLogin', () => {
  const runPostLogin = () =>
    new Promise((resolve, reject) => {
      passport.authenticate = (_name, _options, callback) => () =>
        callback(null, user);
      db.UserRole = {
        findOne: () => Promise.resolve({ role: { name: 'admin' } }),
      };
      clientAuth.initializeClientAuth = () => Promise.resolve();
      clientAuth.saveSession = () => Promise.resolve();

      const result = { loggedIn: false, redirect: null };
      const postReq = {
        ...req,
        client: { id: 1, clientId: 'client', config: {} },
        redirectUri: 'https://example.com/callback',
        session: {},
        brute: { resetKey: () => {} },
        flash: () => {},
        logIn: (_user, _options, cb) => {
          result.loggedIn = true;
          cb();
        },
      };
      const res = {
        redirect: (url) => {
          result.redirect = url;
          resolve(result);
        },
      };
      authCode.postLogin(postReq, res, reject);
    });

  test('logs in the request that consumes a privileged code', async () => {
    const result = await runPostLogin();
    expect(result.loggedIn).toBe(true);
    expect(result.redirect).toMatch(/^\/dialog\/authorize/);
  });

  test('does not log in when a concurrent login already consumed the code', async () => {
    destroyedCount = 0;
    const result = await runPostLogin();
    expect(result.loggedIn).toBe(false);
    expect(result.redirect).not.toMatch(/^\/dialog\/authorize/);
  });
});
