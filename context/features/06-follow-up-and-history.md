# Feature 06: Follow-ups & history

## Goal
Follow-up questions ("and what about the second one?") find the right chunks and get answers that fit the conversation, and reopening a chat shows its full history.

## Scope
- **chat-service, in the answer flow (`answerTaken`)** — flow B steps B2–B3 in `architecture.md`:
  1. Load the last `CHAT_HISTORY_LIMIT` answered messages of the chat (user + assistant, oldest first), excluding the current question.
  2. **Rewrite step** (only when there is history): one short, non-streamed LLM call that turns the question + history into a standalone search question. No history → use the question as is, no extra LLM call.
  3. Embed and search with the **rewritten** question.
  4. The answer prompt gets the history + the **original** question + the numbered chunks. The user always sees their original question.
  5. Log the rewritten question next to the original (same log line as the retrieval scores).
  6. If the rewrite call fails, fall back to the original question and log a warning. Don't fail the answer.
- Keep the rewrite prompt and the history formatting as pure functions (e.g. `buildRewritePrompt`, `formatHistory`), next to the existing prompt builder.
- Assistant messages in the history keep their text but drop citation markers like `[3]` (they refer to chunks the new prompt doesn't have).
- **web**: opening a chat from the sidebar loads all messages with their citations (chips work like on fresh answers) and scrolls to the latest message.

## Out of scope
- Summarizing long histories, token-based history trimming (the message count limit is enough for the MVP).
- Changes to ingestion, SSE events, or the data model.

## Acceptance criteria
- [ ] Ask "What is X?", then "And how does it work?" → the second answer is about X, and the log shows a standalone rewritten question
- [ ] The first question in a chat makes no rewrite call (check the log)
- [ ] A forced rewrite failure still produces an answer, using the original question
- [ ] Reopening a chat shows every message with working citation chips
- [ ] Unit tests: history formatting (order, limit, citation markers removed), rewrite prompt, fallback on rewrite failure (LLM mocked)
- [ ] Build, lint and tests pass

## Technical notes
- `CHAT_HISTORY_LIMIT` already exists in config (`architecture.md` §9); default 6 messages.
- Use the same `LLM_MODEL` for the rewrite call; it's short, so latency stays low.
- Counts against the free-tier quota: one extra LLM call per follow-up, none for first questions.

## Open questions
- None.