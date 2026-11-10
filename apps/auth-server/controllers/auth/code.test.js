import { afterEach, beforeEach, describe, expect, test } from 'vitest';

const db = require('../../db');
const authCode = require('./code');

const req = { body: { unique_code: 'secret' }, query: {}, client: { id: 1 } };
const user = { id: 7 };

let originalUniqueCode;
let destroyed;

beforeEach(() => {
  originalUniqueCode = db.UniqueCode;
  destroyed = [];
  db.UniqueCode = {
    destroy: (options) => {
      destroyed.push(options.where);
      return Promise.resolve(1);
    },
  };
});

afterEach(() => {
  db.UniqueCode = originalUniqueCode;
});

describe('code.consumePrivilegedCode', () => {
  test.each(['admin', 'moderator', 'editor'])(
    'removes the code after a %s logs in with it',
    async (name) => {
      await authCode.consumePrivilegedCode(req, user, { role: { name } });
      expect(destroyed).toEqual([{ code: 'secret', clientId: 1, userId: 7 }]);
    }
  );

  test('keeps the code of a regular member', async () => {
    await authCode.consumePrivilegedCode(req, user, {
      role: { name: 'member' },
    });
    expect(destroyed).toEqual([]);
  });
});
