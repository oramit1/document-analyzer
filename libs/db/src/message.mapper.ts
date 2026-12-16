import type { MessageDto } from '@app/shared';
import type { MessageDocument } from './message.schema.ts';

export function toMessageDto(message: MessageDocument): MessageDto {
  return {
    id: message.id,
    chatId: message.chatId.toHexString(),
    role: message.role,
    content: message.content,
    status: message.status,
    citations: message.citations.map((citation) => ({
      ref: citation.ref,
      chunkId: citation.chunkId.toHexString(),
      page: citation.page,
      startLine: citation.startLine,
      endLine: citation.endLine,
      snippet: citation.snippet,
    })),
    createdAt: message.createdAt.toISOString(),
  };
}
