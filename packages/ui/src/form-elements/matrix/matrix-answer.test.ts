import { describe, expect, it } from 'vitest';

import { isMatrixAnswerForRow } from './matrix-answer';

describe('isMatrixAnswerForRow', () => {
  it('matches an answer in the same row', () => {
    expect(isMatrixAnswerForRow('1_0', '1')).toBe(true);
    expect(isMatrixAnswerForRow('10_0', '10')).toBe(true);
  });

  it('does not match an answer in a row that starts with the same digit', () => {
    expect(isMatrixAnswerForRow('10_0', '1')).toBe(false);
    expect(isMatrixAnswerForRow('11_2', '1')).toBe(false);
    expect(isMatrixAnswerForRow('19_1', '1')).toBe(false);
  });
});
