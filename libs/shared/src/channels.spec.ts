import { describe, expect, it } from 'vitest';
import { chatChannel } from './channels.ts';

describe('chatChannel', () => {
  it('builds the Pub/Sub channel name for a chat', () => {
    expect(chatChannel('abc123')).toBe('chat:abc123');
  });
});
