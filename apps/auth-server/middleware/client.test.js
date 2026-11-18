import { describe, expect, test } from 'vitest';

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
