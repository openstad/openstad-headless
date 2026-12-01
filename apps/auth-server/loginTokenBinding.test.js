import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('./db');
require('./auth');
const passport = require('passport');
const tokenUrl = require('./services/tokenUrl');
const tokenSMS = require('./services/tokenSMS');
const tokenMw = require('./middleware/token');
const hashPhoneNumber = require('./utils/hashPhoneNumber');

const adminClient = { id: 1, clientId: 'admin' };
const clientA = { id: 5, clientId: 'a' };
const clientB = { id: 7, clientId: 'b' };
const user = { id: 9, update: vi.fn().mockResolvedValue({ id: 9 }) };

let rows;

// In-memory login_tokens: findOne honours every plain key of the where clause
const fakeFindOne = async ({ where }) =>
  rows.find((row) =>
    Object.entries(where).every(
      ([key, value]) =>
        (value && typeof value === 'object') || row[key] === value
    )
  ) || null;

const verify = (name, token, client, req) =>
  new Promise((resolve) => {
    passport
      ._strategy(name)
      ._verify(token, (err, u) => resolve({ err, user: u }), client, req);
  });

const smsReq = (number) => ({
  session: { smsPhoneHash: hashPhoneNumber(number) },
});

beforeEach(() => {
  rows = [];
  vi.spyOn(db.LoginToken, 'findOne').mockImplementation(fakeFindOne);
  vi.spyOn(db.LoginToken, 'create').mockImplementation(async (row) => {
    rows.push(row);
    return row;
  });
  vi.spyOn(db.User, 'findOne').mockResolvedValue(user);
});

afterEach(() => vi.restoreAllMocks());

describe('url login token binding', () => {
  it('accepts a token on the client it was issued for', async () => {
    await tokenUrl.format(clientA, { id: 9 }, '/x');
    expect((await verify('url', rows[0].token, clientA)).user).toBe(user);
  });

  it('rejects a token from client A at client B', async () => {
    await tokenUrl.format(clientA, { id: 9 }, '/x');
    const { err, user: u } = await verify('url', rows[0].token, clientB);
    expect(err).toBe('Token not found');
    expect(u).toBeUndefined();
  });

  it('keeps the admin login link working on the admin client', async () => {
    await tokenUrl.format(adminClient, { id: 9 }, '/x', true);
    expect(rows[0]).toMatchObject({ clientId: 1, authType: 'Url' });
    expect((await verify('url', rows[0].token, adminClient)).user).toBe(user);

    const req = {
      query: { token: rows[0].token },
      body: {},
      client: adminClient,
    };
    await new Promise((resolve) => tokenMw.addUser(req, {}, resolve));
    expect(req.user).toBe(user);
  });

  it('rejects an admin link at another client in the token middleware', async () => {
    await tokenUrl.format(adminClient, { id: 9 }, '/x', true);
    const req = { query: { token: rows[0].token }, body: {}, client: clientB };
    const err = await new Promise((resolve) =>
      tokenMw.addUser(req, {}, resolve)
    );
    expect(err.name).toBe('LoginTokenNotFound');
  });

  it('rejects a token without binding (issued before the migration)', async () => {
    rows.push({ token: 'legacy', userId: 9, valid: true });
    expect((await verify('url', 'legacy', clientA)).err).toBe(
      'Token not found'
    );
  });
});

describe('sms login token binding', () => {
  const issue = (client, number) =>
    tokenSMS.format(client, { id: 9, phoneNumber: number });
  const redeem = (token, client, number) =>
    verify('phonenumber', token, client, smsReq(number));

  it('stores only the hash of the phone number', async () => {
    await issue(clientA, '0612345678');
    expect(rows[0].hashedPhoneNumber).toBe(hashPhoneNumber('0612345678'));
    expect(JSON.stringify(rows[0])).not.toContain('0612345678');
  });

  it('accepts the code for the same client and phone number', async () => {
    const token = await issue(clientA, '0612345678');
    expect((await redeem(token, clientA, '0612345678')).user).toEqual({
      id: 9,
    });
  });

  it('rejects an SMS token for another phone number', async () => {
    const token = await issue(clientA, '0612345678');
    expect((await redeem(token, clientA, '0687654321')).err).toBe(
      'Token not found'
    );
  });

  it('rejects an SMS token without a phone number in the session', async () => {
    const token = await issue(clientA, '0612345678');
    const res = await verify('phonenumber', token, clientA, { session: {} });
    expect(res.err).toBe('Token not found');
  });

  it('rejects an SMS token from client A at client B', async () => {
    const token = await issue(clientA, '0612345678');
    expect((await redeem(token, clientB, '0612345678')).err).toBe(
      'Token not found'
    );
  });

  it('rejects a Url token on the SMS path and an SMS token on the Url path', async () => {
    rows.push({
      token: 'ab12c',
      userId: 9,
      clientId: 5,
      authType: 'Url',
      hashedPhoneNumber: hashPhoneNumber('0612345678'),
      valid: true,
    });
    expect((await redeem('ab12c', clientA, '0612345678')).err).toBe(
      'Token not found'
    );

    const smsToken = await issue(clientA, '0612345678');
    expect((await verify('url', smsToken, clientA)).err).toBe(
      'Token not found'
    );
  });
});
