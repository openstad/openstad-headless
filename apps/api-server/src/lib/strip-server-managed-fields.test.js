import { describe, expect, it } from 'vitest';

import { stripServerManagedFields } from './strip-server-managed-fields.js';

describe('stripServerManagedFields', () => {
  it('drops id and timestamps but keeps other keys', () => {
    const input = {
      id: 4294967295,
      createdAt: '2001-01-01',
      updatedAt: '2001-01-01',
      deletedAt: '2001-01-01',
      title: 'x',
    };

    expect(stripServerManagedFields(input)).toEqual({ title: 'x' });
    expect(input.id).toBe(4294967295);
  });
});
