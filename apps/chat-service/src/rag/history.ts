import { MessageRole } from '@app/shared';
import { stripCitationMarkers } from './citation-mapper.js';
import type { LlmPrompt } from './llm-provider.js';

export interface HistoryMessage {
  role: MessageRole;
  content: string;
}

/** The last `limit` messages, oldest first, one "User:"/"Assistant:" entry each. */
export function formatHistory(messages: readonly HistoryMessage[], limit: number): string {
  if (limit <= 0) return '';
  return messages
    .slice(-limit)
    .map((message) =>
      message.role === MessageRole.User
        ? `User: ${message.content}`
        : `Assistant: ${stripCitationMarkers(message.content)}`,
    )
    .join('\n');
}

export const REWRITE_SYSTEM_PROMPT = [
  'You rewrite the latest question of a conversation about a PDF document into a standalone search question.',
  'Rules:',
  '- Replace pronouns and references ("it", "the second one", "that") with what they refer to in the conversation.',
  '- Keep the meaning of the latest question; do not answer it and do not add new topics.',
  '- If the question is already standalone, return it unchanged.',
  '- Reply with the rewritten question only, in English, on one line.',
].join('\n');

export function buildRewritePrompt(history: string, question: string): LlmPrompt {
  return {
    system: REWRITE_SYSTEM_PROMPT,
    user: `Conversation:\n${history}\n\nLatest question: ${question}`,
  };
}

/** The model's rewrite as one clean line ('' when it gave nothing usable). */
export function cleanRewrite(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“]+|["'”]+$/g, '')
    .trim();
}
