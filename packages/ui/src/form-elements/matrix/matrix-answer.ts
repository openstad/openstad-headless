export const isMatrixAnswerForRow = (answer: string, rowTrigger: string) =>
  answer.startsWith(`${rowTrigger}_`);
