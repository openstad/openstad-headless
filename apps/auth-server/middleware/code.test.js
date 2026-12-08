import { describe, expect, test, vi } from 'vitest';

const db = require('../db');
const codeMw = require('./code');

describe('codeMw.create', () => {
  test.each(['0', '-1', 'abc', 'Infinity', '1.5', '999999999'])(
    'rejects amount %s with 400',
    async (amount) => {
      const next = vi.fn();
      await codeMw.create({ query: { amount }, client: { id: 1 } }, {}, next);
      expect(next.mock.calls[0][0].status).toBe(400);
    }
  );

  test('stores the insert error on the task and does not reject', async () => {
    db.UniqueCode = { create: vi.fn().mockRejectedValue(new Error('db down')) };
    const next = vi.fn();
    const req = { query: { amount: '3' }, client: { id: 1 } };
    await expect(codeMw.create(req, {}, next)).resolves.toBeUndefined();
    expect(next).toHaveBeenCalledWith(null, expect.any(Object));
    expect(db.UniqueCode.create).toHaveBeenCalledTimes(1);
    const Tasks = require('../memoryStorage/tasks');
    expect((await Tasks.find(req.taskId)).error).toBe('db down');
  });
});
