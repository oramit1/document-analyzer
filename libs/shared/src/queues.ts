export const INGEST_QUEUE = 'ingest';
export const ANSWER_QUEUE = 'answer';

export interface IngestJobPayload {
  fileId: string;
}

export interface AnswerJobPayload {
  chatId: string;
  messageId: string;
}
