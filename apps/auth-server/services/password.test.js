import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = require('../db');
const password = require('./password');

let original;
beforeEach(() => {
  original = db.PasswordResetToken;
  db.PasswordResetToken = {
    findOne: vi.fn().mockResolvedValue({ id: 1, valid: true }),
    update: vi.fn().mockResolvedValue([1]),
    create: vi.fn(async (values) => values),
  };
});
afterEach(() => {
  db.PasswordResetToken = original;
});

describe('password.formatResetLink', () => {
  it('stores a valid token for the user and links to it', async () => {
    const url = await password.formatResetLink(
      { clientId: 'client-123' },
      { id: 5 },
      ''
    );
    const values = db.PasswordResetToken.create.mock.calls[0][0];

    expect(values).toEqual(expect.objectContaining({ userId: 5, valid: true }));
    expect(url).toContain(`token=${values.token}`);
    expect(url).toContain('clientId=client-123');
  });
});

describe('password.invalidateTokensForUser', () => {
  it('marks every reset token of the user as invalid', async () => {
    await expect(password.invalidateTokensForUser(5)).resolves.toBeUndefined();
    expect(db.PasswordResetToken.update).toHaveBeenCalledWith(
      { valid: false },
      { where: { userId: 5 } }
    );
  });

  it('does nothing without a user id', async () => {
    await password.invalidateTokensForUser(undefined);
    expect(db.PasswordResetToken.update).not.toHaveBeenCalled();
  });
});
