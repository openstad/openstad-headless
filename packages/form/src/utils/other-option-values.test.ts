import { describe, expect, test } from 'vitest';

import { pickOtherOptionValues } from './other-option-values';

describe('pickOtherOptionValues', () => {
  test('returns the stored other-option texts of the field', () => {
    expect(
      pickOtherOptionValues(
        {
          meest: '["a"]',
          meest_0_other: 'tekst',
          meest_1_other: '',
          meest2_0_other: 'x',
          vraag2: 'y',
        },
        'meest'
      )
    ).toEqual({ meest_0_other: 'tekst', meest_1_other: '' });
  });

  test('skips values that are not strings', () => {
    expect(pickOtherOptionValues({ meest_0_other: 3 }, 'meest')).toEqual({});
  });

  test('returns an empty object when nothing is stored', () => {
    expect(pickOtherOptionValues({}, 'meest')).toEqual({});
  });
});
