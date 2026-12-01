import { describe, expect, test, vi } from 'vitest';

const TokenStrategy = require('./token-strategy');

const run = (req) => {
  const verify = vi.fn((token, done) => done(null, { id: 1 }));
  const strategy = new TokenStrategy({ varName: 'token' }, verify);
  strategy.success = vi.fn();
  strategy.authenticate(req);
  return { verify, success: strategy.success };
};

describe('TokenStrategy', () => {
  test('passes a single string token to verify', () => {
    const { verify, success } = run({ body: { token: 'abcde' }, query: {} });
    expect(verify).toHaveBeenCalledWith(
      'abcde',
      expect.any(Function),
      undefined,
      expect.objectContaining({ body: { token: 'abcde' } })
    );
    expect(success).toHaveBeenCalledWith({ id: 1 }, undefined);
  });

  test.each([
    ['array in body', { body: { token: ['aaaaa', 'bbbbb'] }, query: {} }],
    ['array in query', { body: {}, query: { token: ['aaaaa', 'bbbbb'] } }],
    ['object in body', { body: { token: { a: 'aaaaa' } }, query: {} }],
    ['missing', { body: {}, query: {} }],
  ])('rejects a token that is not a single string (%s)', (_, req) => {
    const { verify, success } = run(req);
    expect(verify).not.toHaveBeenCalled();
    expect(success).toHaveBeenCalledWith(undefined, undefined);
  });
});
