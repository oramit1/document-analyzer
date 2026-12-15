import type { ChatSummary } from '@app/shared';
import type { ChatDocument } from './schemas/chat.schema.js';

export function toChatSummary(chat: ChatDocument): ChatSummary {
  return {
    id: chat.id,
    title: chat.title,
    createdAt: chat.createdAt.toISOString(),
    updatedAt: chat.updatedAt.toISOString(),
  };
}
