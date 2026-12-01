import { NextRequest, NextResponse } from 'next/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('iron-session', () => ({
  getIronSession: async () => ({ save: vi.fn(), destroy: vi.fn() }),
}));

let authMiddleware: typeof import('@/auth').authMiddleware;

beforeAll(async () => {
  process.env.URL = 'http://admin.test';
  process.env.API_URL = 'http://api.test';
  process.env.COOKIE_SECRET = 'a-test-secret-that-is-at-least-32-characters';
  ({ authMiddleware } = await import('@/auth'));
});

describe('the admin api proxy without a session', () => {
  it('answers 401 to an api request without a session', async () => {
    const response = await authMiddleware(
      new NextRequest('http://admin.test/api/openstad/api/project/2'),
      NextResponse.next()
    );

    expect(response.status).toBe(401);
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
    expect(await response.json()).toEqual({
      status: 401,
      message:
        'Je bent niet meer ingelogd. Ververs de pagina om opnieuw in te loggen.',
    });
  });

  it('still sends a page without a session to the login', async () => {
    const response = await authMiddleware(
      new NextRequest('http://admin.test/projects/2'),
      NextResponse.next()
    );

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toMatch(
      /^http:\/\/api\.test\/auth\/project\/1\/login/
    );
  });
});
