import { describe, expect, it } from 'vitest';

import { reopenLastAnswer } from './reopen-last-answer';

describe('reopenLastAnswer', () => {
  it('moves the last answer to previousAnswers when every card is answered', () => {
    expect(
      reopenLastAnswer(['1', '2', '3'], { 1: 'a', 2: 'b', 3: 'a' })
    ).toEqual({
      answers: { 1: 'a', 2: 'b' },
      previousAnswers: { 3: 'a' },
    });
  });

  it('keeps the answers when a card is still unanswered', () => {
    const answers = { 1: 'a', 2: 'b' };

    expect(reopenLastAnswer(['1', '2', '3'], answers)).toEqual({
      answers,
      previousAnswers: {},
    });
  });

  it('keeps the answers when there are no cards', () => {
    expect(reopenLastAnswer([], {})).toEqual({
      answers: {},
      previousAnswers: {},
    });
  });

  it('reopens a skipped last card', () => {
    expect(reopenLastAnswer(['1', '2'], { 1: 'a', 2: 'skipped' })).toEqual({
      answers: { 1: 'a' },
      previousAnswers: { 2: 'skipped' },
    });
  });

  it('treats an empty answer as unanswered', () => {
    const answers = { 1: 'a', 2: '' };

    expect(reopenLastAnswer(['1', '2'], answers)).toEqual({
      answers,
      previousAnswers: {},
    });
  });
});
