import type { FileStatus, MessageRole, MessageStatus } from './enums.ts';
import type { Citation } from './sse-events.ts';

// Dates travel as ISO 8601 strings.

export interface ChatSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileSummary {
  id: string;
  originalName: string;
  sizeBytes: number;
  status: FileStatus;
  error: string | null;
}

export interface ChatDetail extends ChatSummary {
  file: FileSummary | null;
}

export interface UploadUrlRequest {
  originalName: string;
  sizeBytes: number;
  contentType: string;
}

export interface UploadUrlResponse {
  fileId: string;
  uploadUrl: string;
}

export interface ConfirmUploadRequest {
  fileId: string;
  question?: string;
}

export interface AskRequest {
  question: string;
}

export interface MessageDto {
  id: string;
  chatId: string;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  citations: Citation[];
  createdAt: string;
}
