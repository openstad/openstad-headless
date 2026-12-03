export type ReopenedAnswers = {
  answers: Record<string, string>;
  previousAnswers: Record<string, string>;
};

export function reopenLastAnswer(
  cardIds: string[],
  answers: Record<string, string>
): ReopenedAnswers {
  const allAnswered =
    cardIds.length > 0 && cardIds.every((id) => !!answers[id]);
  if (!allAnswered) {
    return { answers, previousAnswers: {} };
  }
  const lastId = cardIds[cardIds.length - 1];
  const { [lastId]: lastAnswer, ...rest } = answers;
  return { answers: rest, previousAnswers: { [lastId]: lastAnswer } };
}
