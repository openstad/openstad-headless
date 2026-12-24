import { createRequire } from 'module';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

const db = require('../../db');
const password = require('../../services/password');
const emailService = require('../../services/email');

const findOne = vi.fn();
const origUser = db.User;
db.User = { findOne };

const invalidateSpy = vi.spyOn(password, 'invalidateTokensForUser');
const linkSpy = vi.spyOn(password, 'formatResetLink');
const sendSpy = vi.spyOn(emailService, 'send');
const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

const forgot = require('./forgot');

afterAll(() => {
  invalidateSpy.mockRestore();
  linkSpy.mockRestore();
  sendSpy.mockRestore();
  logSpy.mockRestore();
  db.User = origUser;
});

const sentMessage =
  'Als dit e-mailadres bij ons bekend is, hebben we je een e-mail gestuurd met een link om je wachtwoord te resetten. Kijk ook in je spam-map.';
const forgotUrl = '/auth/local/forgot?clientId=client-123&redirect_uri=';

const knownUser = (overrides = {}) => ({
  id: 5,
  email: 'known@example.com',
  name: ' Jane ',
  ...overrides,
});

const makeReq = (email) => ({
  client: { clientId: 'client-123', name: 'Test', config: {} },
  body: { email },
  flash: vi.fn(),
});

const submit = async (email) => {
  const req = makeReq(email);
  const res = { redirect: vi.fn() };
  const next = vi.fn();
  forgot.postForgot(req, res, next);
  await vi.waitFor(() => expect(res.redirect).toHaveBeenCalled());
  return { req, res, next };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  findOne.mockReset();
  invalidateSpy.mockReset().mockResolvedValue(undefined);
  linkSpy.mockReset().mockResolvedValue('https://auth.example.com/reset');
  sendSpy.mockReset().mockResolvedValue(undefined);
  logSpy.mockClear();
});

describe('forgot.postForgot', () => {
  it('answers an unknown address without sending mail', async () => {
    findOne.mockResolvedValue(null);
    const { req, res } = await submit('nobody@example.com');

    expect(req.flash).toHaveBeenCalledWith('success', { msg: sentMessage });
    expect(res.redirect).toHaveBeenCalledWith(forgotUrl);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('answers a known address the same way and sends the reset mail', async () => {
    findOne.mockResolvedValue(knownUser());
    const { req, res } = await submit('known@example.com');
    await vi.waitFor(() => expect(sendSpy).toHaveBeenCalled());

    expect(req.flash.mock.calls).toEqual([['success', { msg: sentMessage }]]);
    expect(res.redirect).toHaveBeenCalledWith(forgotUrl);
    expect(invalidateSpy).toHaveBeenCalledWith(5);
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: 'known@example.com',
        toName: 'Jane',
      })
    );
  });

  it('answers before the reset mail is sent', async () => {
    findOne.mockResolvedValue(knownUser());
    sendSpy.mockReturnValue(new Promise(() => {}));
    const { req } = await submit('known@example.com');

    expect(req.flash).toHaveBeenCalledWith('success', { msg: sentMessage });
  });

  it('keeps the same answer when sending the mail fails', async () => {
    findOne.mockResolvedValue(knownUser());
    sendSpy.mockRejectedValue(new Error('smtp down'));
    const { req, res, next } = await submit('known@example.com');
    await vi.waitFor(() =>
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('password reset error: smtp down')
      )
    );
    await settle();

    expect(req.flash.mock.calls).toEqual([['success', { msg: sentMessage }]]);
    expect(res.redirect.mock.calls).toEqual([[forgotUrl]]);
    expect(next).not.toHaveBeenCalled();
  });

  it('sends the mail to a user without a name', async () => {
    findOne.mockResolvedValue(knownUser({ name: null }));
    const { req } = await submit('known@example.com');
    await vi.waitFor(() => expect(sendSpy).toHaveBeenCalled());

    expect(req.flash.mock.calls).toEqual([['success', { msg: sentMessage }]]);
    expect(sendSpy.mock.calls[0][0].toEmail).toBe('known@example.com');
  });

  it('asks for an address when none is given', async () => {
    const { req, res } = await submit('  ');

    expect(req.flash).toHaveBeenCalledWith('error', {
      msg: 'Vul je e-mailadres in.',
    });
    expect(res.redirect).toHaveBeenCalledWith(forgotUrl);
    expect(findOne).not.toHaveBeenCalled();
  });
});
