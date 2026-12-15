import { describe, expect, it } from 'vitest';
import { decodeChatEvent, encodeChatEvent } from './chat-events.ts';
import { FileStatus } from './enums.ts';
import { SseEventType, type SseEvent } from './sse-events.ts';

describe('chat events', () => {
  it('survive encode → decode', () => {
    const event: SseEvent = { type: SseEventType.Status, data: { fileStatus: FileStatus.Ready } };

    expect(decodeChatEvent(encodeChatEvent(event))).toEqual(event);
  });

  it.each([
    'not json',
    'null',
    '{"type":"unknown","data":{}}',
    '{"type":"status"}',
    '{"type":"status","data":"ready"}',
  ])('decodeChatEvent rejects %s', (raw) => {
    expect(decodeChatEvent(raw)).toBeNull();
  });
});
