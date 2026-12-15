import type { MessageDto } from '@app/shared';
import type { MessageDocument } from './schemas/message.schema.js';

export function toMessageDto(message: MessageDocument): MessageDto {
  return {
    id: message.id,
    chatId: message.chatId.toHexString(),
    role: message.role,
    content: message.content,
    status: message.status,
    citations: message.citations.map((citation) => ({
      chunkId: citation.chunkId.toHexString(),
      page: citation.page,
      startLine: citation.startLine,
      endLine: citation.endLine,
      snippet: citation.snippet,
    })),
    createdAt: message.createdAt.toISOString(),
  };
}
