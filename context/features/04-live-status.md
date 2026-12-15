# Feature 04: Live status (SSE)

## Goal
The chat page updates live when the file becomes ready, and the hand-off to answering exists.

## Scope
- **chat-service**
  - `GET /chats/:id/events` (SSE): on connect, subscribe to Redis channel `chatChannel(chatId)` and forward events; send the current file status first; heartbeat every 15s; unsubscribe on disconnect.
  - Processor for `answer {chatId, messageId}`: for now, publishes `status {fileStatus: ready}` to the chat channel and logs the message id (answering comes in 05).
- **ingestion-worker**: after `status: ready`, enqueue `answer {chatId, messageId}` for the pending message; on failure publish `status {fileStatus: failed}`.
- **web**: one service wrapping `EventSource` per chat with typed events; chat page shows status changes live; reconnect reloads chat state from core-api.
- Separate Redis connections for BullMQ and Pub/Sub.

## Out of scope
- RAG, LLM calls, `POST /ask`.

## Acceptance criteria
- [ ] Upload → the chat page moves from "processing" to "ready" without refresh
- [ ] A failed ingestion shows "failed" live
- [ ] Closing the tab removes the subscription (log)
- [ ] Build, lint and tests pass

## Technical notes
- SSE goes through the Angular proxy: make sure it doesn't buffer (test with a slow event stream).