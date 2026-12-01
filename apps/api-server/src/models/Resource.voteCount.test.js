import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');

describe('Resource includeVoteCount scope', () => {
  it('escapes voteValues[].value instead of interpolating it into SQL', () => {
    const value = 'x") + 4242 + ("';
    const scope = db.Resource.scopes().includeVoteCount({
      voteValues: [{ label: 'x', value }],
    });
    const [literal, alias] = scope.attributes.include[0];

    expect(alias).toBe(value);
    expect(literal.val).toContain(
      `v.opinion    = ${db.sequelize.escape(value)}`
    );
    expect(literal.val).not.toContain(`"${value}"`);
  });
});
