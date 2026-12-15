# Feature 05: Answering (RAG)

## Goal
Questions are answered only from the file, streamed live, with page/line citations, or "I don't know".

## Scope
- **Vector index**: Atlas Vector Search index on `chunks.embedding` (768 dims, cosine) with `fileId` as a filter field, created on startup if missing.
- **chat-service `rag` module** (flow B in `architecture.md` §6):
  - Take the message atomically (`pending` → `answering`); skip if already taken.
  - Embed the question → `$vectorSearch` filtered by `fileId`, top `RETRIEVAL_TOP_K`.
  - Best score below `MIN_RELEVANCE_SCORE` → assistant message "I don't know" (no LLM call).
  - Prompt: system rules (answer only from sources, cite as `[n]`, say "I don't know" if the sources don't contain it) + numbered chunks + question.
  - `GeminiLlmProvider` with streaming; publish `token` events; at the end map `[n]` → `citations` (page, startLine, endLine, snippet), publish `citations` then `done`.
  - Save the assistant message (content, citations, token usage), mark the user message `answered`. Errors → `error` event, message `failed`.
- The `answer` job processor (from 04) now runs this pipeline.
- `POST /chats/:id/ask {question}`: only when the file is `ready`; saves a pending user message, enqueues `answer`, returns `202`.
- **web**: question input (enabled when ready), streamed assistant message, citations shown as "p. X, lines a–b" with the snippet on hover/click.
  - Composer state comes from what the client already has: file `processing` → locked ("Processing file…"); `ready` and no pending/answering user message → open; a pending/answering user message → locked with a "thinking" indicator until `done` or `error` arrives; `failed` → error message.
  - Opening a chat whose last user message is still pending/answering shows the "thinking" indicator and waits for the stream.

## Out of scope
- Chat history in the prompt, follow-up rewriting (06). Timeouts/cancellation (07).

## Acceptance criteria
- [ ] Upload + question → answer streams in, with correct page/line citations
- [ ] A question the file doesn't cover → "I don't know"
- [ ] A second question in the same chat works via `/ask`
- [ ] Unit tests: prompt building, citation mapping, threshold decision (LLM and embeddings mocked)
- [ ] Build, lint and tests pass