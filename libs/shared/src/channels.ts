const CHAT_CHANNEL_PREFIX = 'chat:';

export function chatChannel(chatId: string): string {
  return `${CHAT_CHANNEL_PREFIX}${chatId}`;
}
