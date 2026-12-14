import { describe, expect, test } from 'vitest';

import { getExistingValue } from './existing-value';

const resource = {
  title: 'Mijn inzending',
  extraData: { organisatie: 'Buurthuis' },
  tags: [
    { id: 1, type: 'Thema', name: 'Groen' },
    { id: 2, type: 'Thema', name: 'Kunst' },
    { id: 3, type: 'Wijk', name: 'Moerwijk' },
  ],
  statuses: [{ id: 7, name: 'open' }],
};

describe('getExistingValue', () => {
  test('checkbox tag field: returns every saved tag of that type', () => {
    expect(
      getExistingValue({ fieldKey: 'tags[Thema]', type: 'checkbox' }, resource)
    ).toEqual(['1', '2']);
  });

  test('dropdown tag field: returns the first saved tag', () => {
    expect(
      getExistingValue({ fieldKey: 'tags[Thema]', type: 'select' }, resource)
    ).toBe('1');
  });

  test('tag field marked multiple: returns every saved tag of that type', () => {
    expect(
      getExistingValue(
        { fieldKey: 'tags[Thema]', type: 'select', multiple: true },
        resource
      )
    ).toEqual(['1', '2']);
  });

  test('checkbox tag field without saved tags of that type: empty list', () => {
    expect(
      getExistingValue(
        { fieldKey: 'tags[Doelgroep]', type: 'checkbox' },
        resource
      )
    ).toEqual([]);
  });

  test('extraData field: returns the saved value unchanged', () => {
    expect(
      getExistingValue({ fieldKey: 'organisatie', type: 'text' }, resource)
    ).toBe('Buurthuis');
  });

  test('status field: returns the first status id as a string', () => {
    expect(
      getExistingValue({ fieldKey: 'status', type: 'select' }, resource)
    ).toBe('7');
  });
});
