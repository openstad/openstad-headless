// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';

import { getHashBackPath } from './hash-back-path';

describe('getHashBackPath', () => {
  test('returns undefined without a #doc hash', () => {
    expect(getHashBackPath('')).toBeUndefined();
    expect(getHashBackPath('#other=1')).toBeUndefined();
  });

  test('keeps a normal same-origin value unchanged', () => {
    expect(getHashBackPath('#doc=page')).toBe('/page');
    expect(getHashBackPath('#doc=page=1')).toBe('/page=1');
  });

  test('rejects scheme-relative destinations', () => {
    expect(getHashBackPath('#doc=/evil.test')).toBeUndefined();
    expect(getHashBackPath('#doc=\\evil.test')).toBeUndefined();
    expect(getHashBackPath('#doc=/evil.test/path=1')).toBeUndefined();
  });
});
