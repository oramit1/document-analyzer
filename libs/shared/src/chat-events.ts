import { SseEventType, type SseEvent } from './sse-events.ts';

const EVENT_TYPES = new Set<string>(Object.values(SseEventType));

/** Wire format on the `chat:<chatId>` Pub/Sub channel. */
export function encodeChatEvent(event: SseEvent): string {
  return JSON.stringify(event);
}

/** Returns null for anything that is not a well-formed chat event. */
export function decodeChatEvent(raw: string): SseEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  if (!('type' in parsed) || !('data' in parsed)) return null;
  const { type, data } = parsed;
  if (typeof type !== 'string' || !EVENT_TYPES.has(type)) return null;
  if (typeof data !== 'object' || data === null) return null;
  // The type check above is the contract; payload fields are trusted from our own publishers.
  return parsed as SseEvent;
}
