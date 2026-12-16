/** The question was taken and then failed: it is marked `failed`, so retrying can't help. */
export class AnswerFailedError extends Error {
  constructor(messageId: string, options: { cause: unknown }) {
    super(`Answer failed messageId=${messageId}`, options);
    this.name = 'AnswerFailedError';
  }
}
