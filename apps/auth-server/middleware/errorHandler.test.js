import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const errorHandler = require('./errorHandler');

const fakeResponse = ({ headersSent = false } = {}) => {
  const res = { headersSent };
  res.status = vi.fn(() => res);
  res.render = vi.fn();
  res.redirect = vi.fn();
  return res;
};

const fakeRequest = () => ({ method: 'GET', originalUrl: '/', query: {} });

describe('auth error handler', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hands the error to Express once the response was sent', async () => {
    const res = fakeResponse({ headersSent: true });
    const next = vi.fn();
    const err = new Error('connect ETIMEDOUT');

    await errorHandler(err, fakeRequest(), res, next);

    expect(res.render).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(err);
  });

  it('renders the error page for an unhandled error', async () => {
    const res = fakeResponse();
    const next = vi.fn();

    await errorHandler(new Error('boom'), fakeRequest(), res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.render).toHaveBeenCalledWith('errors/500');
    expect(next).not.toHaveBeenCalled();
  });

  it('renders the not found page when no client id is set', async () => {
    const res = fakeResponse();

    await errorHandler(
      new Error('No Client ID is set for login'),
      fakeRequest(),
      res,
      vi.fn()
    );

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.render).toHaveBeenCalledWith('errors/404');
  });
});
