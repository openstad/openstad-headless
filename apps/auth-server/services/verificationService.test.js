import { beforeEach, describe, expect, test, vi } from 'vitest';

// CommonJS modules: stub on the shared module objects instead of vi.mock.
const email = require('./email');
const tokenUrl = require('./tokenUrl');
const verificationService = require('./verificationService');

describe('sendVerification', () => {
  beforeEach(() => {
    email.send = vi.fn().mockResolvedValue();
    tokenUrl.format = vi.fn().mockResolvedValue('https://auth.example/login');
  });

  test('only exposes non-sensitive user fields to the e-mail template', async () => {
    const user = {
      id: 7,
      name: 'Alice',
      email: 'alice@example.org',
      password: 'hash',
      twoFactorToken: 'totp-secret',
      resetPasswordToken: 'reset-token',
    };

    await verificationService.sendVerification(
      user,
      {
        name: 'Client',
        config: { authTypes: { Url: { emailTemplate: 'x' } } },
      },
      'https://site.example'
    );

    const { variables } = email.send.mock.calls[0][0];
    expect(variables.user).toEqual({
      id: 7,
      name: 'Alice',
      email: 'alice@example.org',
    });
  });
});
