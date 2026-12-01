import { createRequire } from 'module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('../../db');

const userCreate = vi.fn().mockResolvedValue(null);
db.User = { create: userCreate };

const anonymous = require('./anonymous');

describe('anonymous.register', () => {
  it('creates the user without an e-mail from the request body', async () => {
    const req = {
      client: { id: 5, clientId: 'c', config: {} },
      session: { createAnonymousUser: true },
      body: { email: 'victim@x.com' },
      flash: vi.fn(),
    };
    const res = { redirect: vi.fn() };

    anonymous.register(req, res, vi.fn());
    await new Promise((r) => setTimeout(r, 0));

    expect(userCreate).toHaveBeenCalledWith({});
  });
});
