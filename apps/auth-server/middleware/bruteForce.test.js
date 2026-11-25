import { describe, expect, it } from 'vitest';

const { bruteKeyFor } = require('./bruteForce');

describe('bruteKeyFor', () => {
  it('does not depend on the session id', () => {
    const base = {
      ip: '1.2.3.4',
      client: { id: 1 },
      body: { email: 'a@b.nl' },
    };
    expect(bruteKeyFor({ ...base, session: { id: 'x' } })).toBe(
      bruteKeyFor({ ...base, session: { id: 'y' } })
    );
  });

  it('separates targets and clients', () => {
    const req = (email, id) => ({
      ip: '1.2.3.4',
      client: { id },
      body: { email },
    });
    expect(bruteKeyFor(req('a@b.nl', 1))).not.toBe(
      bruteKeyFor(req('c@d.nl', 1))
    );
    expect(bruteKeyFor(req('a@b.nl', 1))).not.toBe(
      bruteKeyFor(req('a@b.nl', 2))
    );
  });
});
