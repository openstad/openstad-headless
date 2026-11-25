import { afterEach, describe, expect, it, test, vi } from 'vitest';

import { check2FA } from './client.js';

const clientMw = require('./client');

const validate = ({ authTypes, authType, method, params = {}, query = {} }) => {
  const req = { client: { authTypes }, authType, method, params, query };
  let passed = false;
  clientMw.validate(req, {}, () => {
    passed = true;
  });
  return passed;
};

describe('client.validate', () => {
  test('allows a login method the client has enabled, on GET and POST', () => {
    for (const method of ['GET', 'POST']) {
      expect(
        validate({ authTypes: ['UniqueCode'], authType: 'UniqueCode', method })
      ).toBe(true);
    }
  });

  test('rejects submitting a login method the client has not enabled', () => {
    expect(() =>
      validate({ authTypes: ['Url'], authType: 'UniqueCode', method: 'POST' })
    ).toThrow('Auth types not allowed');
  });

  test('the privileged route does not open non-admin login methods', () => {
    expect(() =>
      validate({
        authTypes: ['Url'],
        authType: 'UniqueCode',
        method: 'POST',
        query: { priviligedRoute: 'admin' },
      })
    ).toThrow('Auth types not allowed');
  });

  test('the privileged route still opens the admin login methods', () => {
    expect(
      validate({
        authTypes: ['UniqueCode'],
        authType: 'Url',
        method: 'GET',
        params: { priviligedRoute: 'admin' },
      })
    ).toBe(true);
  });
});

function createReq(overrides = {}) {
  return {
    client: { id: 1, clientId: 'client-1', twoFactorRoles: ['admin'] },
    user: { id: 5, role: 'admin' },
    currentClientRole: 'admin',
    query: { redirect_uri: 'https://example.com/return' },
    session: {},
    ...overrides,
  };
}

describe('check2FA', () => {
  it('redirects to the two-factor screen when 2FA is not validated', () => {
    const req = createReq();
    const res = { redirect: vi.fn() };
    const next = vi.fn();

    check2FA(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith(
      expect.stringContaining('/auth/two-factor?clientId=client-1')
    );
  });

  it('ignores a manually set global session.twoFactorValid', () => {
    const req = createReq({ session: { twoFactorValid: true } });
    const res = { redirect: vi.fn() };
    const next = vi.fn();

    check2FA(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith(
      expect.stringContaining('/auth/two-factor')
    );
  });

  it('passes when the client auth context has a valid 2FA', () => {
    const req = createReq({ currentClientAuth: { twoFactorValid: true } });
    const res = { redirect: vi.fn() };
    const next = vi.fn();

    check2FA(req, res, next);

    expect(next).toHaveBeenCalledWith();
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it('passes when the client has no twoFactorRoles', () => {
    const req = createReq({
      client: { id: 1, clientId: 'client-1', twoFactorRoles: null },
    });
    const res = { redirect: vi.fn() };
    const next = vi.fn();

    check2FA(req, res, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('passes when the user role is not a two-factor role', () => {
    const req = createReq({ currentClientRole: 'member', user: { id: 5 } });
    const res = { redirect: vi.fn() };
    const next = vi.fn();

    check2FA(req, res, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('asks for 2FA when the session requires it for this client, even without twoFactorRoles', () => {
    const req = createReq({
      client: { id: 1, clientId: 'client-1', twoFactorRoles: null },
      currentClientAuth: { twoFactorRequired: true },
    });
    const res = { redirect: vi.fn() };
    const next = vi.fn();

    check2FA(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.redirect).toHaveBeenCalledWith(
      expect.stringContaining('/auth/two-factor?clientId=client-1')
    );
  });

  it('passes a required 2FA once it is valid for this client', () => {
    const req = createReq({
      client: { id: 1, clientId: 'client-1', twoFactorRoles: null },
      currentClientAuth: { twoFactorRequired: true, twoFactorValid: true },
    });
    const res = { redirect: vi.fn() };
    const next = vi.fn();

    check2FA(req, res, next);

    expect(next).toHaveBeenCalledWith();
  });
});

describe('client.checkRequiredUserFields accessCode', () => {
  const db = require('../db');

  afterEach(() => vi.restoreAllMocks());

  const run = async (accessCode) => {
    const update = vi.fn().mockResolvedValue();
    const req = {
      client: { id: 5, clientId: 'abc', requiredUserFields: ['accessCode'] },
      user: { accessCode, update },
    };
    const res = { redirect: vi.fn() };
    const next = vi.fn();
    await clientMw.checkRequiredUserFields(req, res, next);
    return { update, res, next };
  };

  it('sends a user with a stored but unknown code back to the form', async () => {
    vi.spyOn(db.AccessCode, 'findOne').mockResolvedValue(null);
    const { update, res, next } = await run('bogus');
    expect(next).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ accessCode: null });
    expect(res.redirect).toHaveBeenCalled();
  });

  it('passes a user whose stored code is valid for the client', async () => {
    vi.spyOn(db.AccessCode, 'findOne').mockResolvedValue({ code: 'good' });
    const { next } = await run('good');
    expect(next).toHaveBeenCalled();
  });
});
