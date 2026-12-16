import type { FileStatus } from './enums.ts';

export enum SseEventType {
  Status = 'status',
  Token = 'token',
  Citations = 'citations',
  Done = 'done',
  Error = 'error',
}

export interface Citation {
  /** The `[n]` marker in the answer text this citation belongs to. */
  ref: number;
  chunkId: string;
  page: number;
  startLine: number;
  endLine: number;
  snippet: string;
}

export interface StatusEventData {
  fileStatus: FileStatus;
}

export interface TokenEventData {
  messageId: string;
  text: string;
}

export interface CitationsEventData {
  messageId: string;
  citations: Citation[];
}

export interface DoneEventData {
  messageId: string;
}

export interface ErrorEventData {
  messageId?: string;
  code: string;
  message: string;
}

export type SseEvent =
  | { type: SseEventType.Status; data: StatusEventData }
  | { type: SseEventType.Token; data: TokenEventData }
  | { type: SseEventType.Citations; data: CitationsEventData }
  | { type: SseEventType.Done; data: DoneEventData }
  | { type: SseEventType.Error; data: ErrorEventData };
