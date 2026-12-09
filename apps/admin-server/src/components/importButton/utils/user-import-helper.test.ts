import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  extractUniqueUsersByEmail,
  prepareUsersByEmail,
  rowUserEmail,
} from './user-import-helper';

function mockUserSearch(usersByQuery: Record<string, any[]>) {
  const fetchMock = vi.fn(async (url: string) => {
    const q = new URL(url, 'http://localhost').searchParams.get('q') || '';
    return {
      ok: true,
      json: async () => ({ records: usersByQuery[q] || [] }),
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('rowUserEmail', () => {
  it('reads the address from a nested or a dotted column, trimmed and lower-cased', () => {
    expect(rowUserEmail({ user: { email: ' Jan@Example.nl ' } })).toBe(
      'jan@example.nl'
    );
    expect(rowUserEmail({ 'user.email': 'Jan@Example.nl' })).toBe(
      'jan@example.nl'
    );
    expect(rowUserEmail({ title: 'No user' })).toBe('');
  });
});

describe('extractUniqueUsersByEmail', () => {
  it('collects each address once and keeps the first name it finds', () => {
    const users = extractUniqueUsersByEmail([
      { user: { email: 'jan@example.nl' } },
      { user: { email: 'JAN@example.nl', name: 'Jan de Vries' } },
      { user: { email: 'sanne@example.nl', name: 'Sanne Bakker' } },
      { title: 'No user' },
    ]);

    expect(Array.from(users.values())).toEqual([
      { email: 'jan@example.nl', name: 'Jan de Vries' },
      { email: 'sanne@example.nl', name: 'Sanne Bakker' },
    ]);
  });

  it('skips rows that already name their user by id', () => {
    const users = extractUniqueUsersByEmail([
      { user: { id: 12, email: 'jan@example.nl' } },
    ]);

    expect(users.size).toBe(0);
  });
});

describe('prepareUsersByEmail', () => {
  it('uses the existing user of the project with exactly that address', async () => {
    mockUserSearch({
      'jan@example.nl': [
        { id: 3, email: 'arjan@example.nl' },
        { id: 7, email: 'Jan@Example.nl' },
      ],
    });
    const createUser = vi.fn();

    const mapping = await prepareUsersByEmail(
      new Map([['jan@example.nl', { email: 'jan@example.nl' }]]),
      '2',
      createUser
    );

    expect(mapping.get('jan@example.nl')).toBe(7);
    expect(createUser).not.toHaveBeenCalled();
  });

  it('creates a user with the name from the file when the address is unknown', async () => {
    mockUserSearch({});
    const createUser = vi.fn().mockResolvedValue({ id: 21 });

    const mapping = await prepareUsersByEmail(
      new Map([
        ['piet@example.nl', { email: 'piet@example.nl', name: 'Piet Jansen' }],
      ]),
      '2',
      createUser
    );

    expect(createUser).toHaveBeenCalledWith({
      email: 'piet@example.nl',
      name: 'Piet Jansen',
      projectId: 2,
    });
    expect(mapping.get('piet@example.nl')).toBe(21);
  });

  it('leaves an address out when the user cannot be created or is not an address', async () => {
    mockUserSearch({});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const createUser = vi.fn().mockRejectedValue(new Error('not allowed'));

    const mapping = await prepareUsersByEmail(
      new Map([
        ['piet@example.nl', { email: 'piet@example.nl' }],
        ['geen adres', { email: 'geen adres' }],
      ]),
      '2',
      createUser
    );

    expect(mapping.size).toBe(0);
    expect(createUser).toHaveBeenCalledTimes(1);
  });
});
