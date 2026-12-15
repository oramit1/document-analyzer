import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatChannel } from './channels.ts';

await test('chatChannel builds the Pub/Sub channel name for a chat', () => {
  assert.equal(chatChannel('abc123'), 'chat:abc123');
});
