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

describe('Resource budget validation', () => {
  // Instance validation triggers DB hooks, so assert the attribute rule itself
  it('rejects negative budgets via a min: 0 validator', () => {
    expect(db.Resource.getAttributes().budget.validate).toEqual({ min: 0 });
  });
});
