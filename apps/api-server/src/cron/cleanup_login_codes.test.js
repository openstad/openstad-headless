import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import cleanupModule from './cleanup_login_codes.js';

const { createOnTick } = cleanupModule;

const Op = { lt: Symbol('lt') };

describe('cleanup_login_codes cron', () => {
  let database;

  beforeEach(() => {
    database = {
      LoginCode: { destroy: vi.fn().mockResolvedValue(0) },
      Sequelize: { Op },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('runs every ten minutes', () => {
    expect(cleanupModule.cronTime).toBe('0 */10 * * * *');
  });

  it('deletes codes that expired more than an hour ago', async () => {
    const before = Date.now();

    await createOnTick(database)();

    expect(database.LoginCode.destroy).toHaveBeenCalledTimes(1);
    const { where } = database.LoginCode.destroy.mock.calls[0][0];
    const cutoff = where.expiresAt[Op.lt].getTime();
    expect(cutoff).toBeLessThanOrEqual(before - 60 * 60 * 1000 + 1000);
    expect(cutoff).toBeGreaterThanOrEqual(before - 60 * 60 * 1000 - 1000);
  });

  it('logs a database error instead of throwing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    database.LoginCode.destroy.mockRejectedValue(new Error('db down'));

    await expect(createOnTick(database)()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});
