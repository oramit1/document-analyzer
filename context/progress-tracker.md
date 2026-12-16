# Progress Tracker

The agent updates this file at the end of every run. Keep it short: it's a working log, not documentation.

## Current status

- **Current feature:** `context/features/06-follow-up-and-history.md`
- **State:** done, waiting for review and merge (branch `feature/06-follow-up-and-history`, not committed)
- **Last updated:** 2026-12-16

## Done (newest first)

| Date | Feature | What was done | Notes |
|---|---|---|---|
| 2026-12-16 | 06 follow-ups & history | chat-service: loads the last `CHAT_HISTORY_LIMIT` answered messages before the question (`formatHistory`: oldest first, `[n]` markers removed from answers); with history, one non-streamed `LlmProvider.generate` call rewrites the question (`buildRewritePrompt`, `cleanRewrite`) and the rewrite is embedded/searched; the answer prompt gets the history + the original question. Rewrite error or empty rewrite → original question + warning. Retrieval log line shows `question` and `searchQuery`; saved `usage` sums rewrite + answer tokens. `CHAT_HISTORY_LIMIT` in `.env.example` and validation (default 6). Web: test for reopening a chat with history (no code change needed) | Real run (manual PDF, browser via 4200): "And how do I fix it?" → searchQuery "How do I fix a blinking blue light indicating the burrs need cleaning?", "What about a steady red one?" → "What does a steady red light mean on the coffee grinder?"; first question made no rewrite call; a real 503 on a rewrite fell back to the original question and still answered; reopening from the sidebar showed all 9 messages with 4 working chips, scrolled to the end. 195 tests |
| 2026-12-16 | 05 answering (RAG) | New `libs/providers` (`@app/providers`): Gemini embedding provider moved from the worker, plus `embedQuery` (`RETRIEVAL_QUERY`). chat-service `rag` module: vector index created on startup if missing, `MongoVectorStore` (`$vectorSearch` filtered by `fileId`, waits for the index to catch up), threshold check, prompt builder, `GeminiLlmProvider` (streaming), citation mapping (`[n]` → `ref`, page, lines, snippet), `RagService` (atomic take, tokens → save → citations → done; errors → `error` + question `failed`). `POST /chats/:id/ask` (202 + `MessageDto`). `ref` on citations. `toMessageDto` moved to `libs/db`. Web: question-only composer with locked states, streamed answer, thinking indicator, citation chips with snippet | Real run (headless Chromium, 4200 proxy, fictional manual PDF): upload + question streamed in 3.6 s with correct page/line citation; 2nd question via `/ask` correct; uncovered question → "I don't know." (prompt rule); `MIN_RELEVANCE_SCORE=0.9` → "I don't know." without LLM; `/ask` 400/404/409 checked. 177 tests |
| 2026-12-16 | 04 live status (SSE) | chat-service `GET /chats/:id/events` (`@Sse`, 404/400 before the stream, current file status sent on connect, 15 s heartbeat comment, `X-Accel-Buffering: no`), ref-counted Redis subscriptions per `chat:<chatId>` with subscribe/unsubscribe logs; worker publishes `status` ready/failed right after saving it, then enqueues one `answer` job per pending question (`jobId = messageId`); chat-service `answer` processor only logs. Web: `ChatEventsService` (one `EventSource` per chat, typed events, `reconnected` after a dropped connection), chat page shows the pushed status and reloads chat + messages on ready/failed/reconnect without the loading skeleton | Real run through the 4200 proxy: Processing → Ready live (with and without a question), invalid key → Failed live with the error text, 0 page reloads; closing the page logs `listeners=0`; answer job logged. 122 tests |
| 2026-12-16 | 03 ingestion pipeline | Worker `ingest` processor: S3 download → `PdfJsParser` (pdfjs-dist legacy) → `rebuildLines` (group by y, sort by x, number from 1) → `chunkPages` (whole lines, one page, ~`CHUNK_TARGET_TOKENS` at 4 chars/token, `CHUNK_OVERLAP_LINES` overlap) → `GeminiEmbeddingProvider` (batches of 50, 768 dims, L2-normalized, 429 → retry) → chunks replaced, file `ready`. Final failure → file `failed` + pending messages `failed`. New `libs/db` (`@app/db`) holds all Mongoose schemas incl. `Chunk` | Real run: 3-page PDF → 8 chunks, every chunk's page/line range matches the PDF text, 768-dim unit vectors; re-run keeps 8 chunks; invalid key → 3 attempts → `failed` |
| 2026-12-16 | 02 chats & upload (follow-up) | Browser checks PDF type + size before creating a chat; send flow reuses the chat of a failed attempt; `upload-url` replaces a file still `uploading` (old record + S3 object deleted); local dev data wiped (`docker compose down -v` + `up`, approved) | Replacement verified against real S3 on a scratch DB, then cleaned up; merged into `dev` |
| 2026-12-15 | 02 chats & upload | core-api: Chat/File/Message schemas + indexes, 6 endpoints, presigned PUT (type + exact length signed, 5 min), confirm (HEAD check → `processing` → pending question → `ingest` job, 3 attempts, exponential backoff), `{code, message}` filter, ValidationPipe. Worker: `ingest` processor that only logs. Web: ChatGPT-style shell (sidebar, new chat, composer with PDF chip + progress, chat view, file card, mobile drawer). Health placeholder page removed (approved) | All acceptance criteria verified via curl + headless Chromium; 49 unit/component tests |
| 2026-12-15 | 01 project setup | npm workspaces monorepo; web (Angular 22), core-api / chat-service / ingestion-worker (NestJS 12) scaffolded with official CLIs; `libs/shared` contracts; docker compose (atlas-local, Redis, SeaweedFS); config validation; `/health` on both APIs; worker startup connection logs; dev-server proxy; placeholder page; root ESLint + Prettier; README | All acceptance criteria verified locally; build, lint, tests pass |
| 2026-12-15 | setup | Context files, roadmap and feature 01 spec created | — |

## Next steps

1. Review feature 06; on approval commit, merge into `dev`, push.
2. Feature 07 (reliability & observability): plan first, then approval.

## Decisions made during work

- 2026-12-15 · **S3 store is SeaweedFS (`chrislusf/seaweedfs`, `weed mini -bucket=…`) instead of MinIO** · MinIO no longer publishes pullable Docker images. Approved by user. Bucket is created by SeaweedFS on startup instead of a separate one-off container. `code-standards.md` already updated by the user.
- 2026-12-15 · Removed NestJS 12 scaffold extras: `@nestjs/observe` (telemetry), `@nestjs/mau` + `deploy` script, per-app `AGENTS.md`/`CLAUDE.md`, oxlint configs, generated per-app READMEs · approved by user; only root `CLAUDE.md` + `/context` instruct agents.
- 2026-12-15 · NestJS 12 apps are ESM and test with **Vitest** (scaffold default; relative imports end in `.js`). `libs/shared` is ESM, built with `tsc` to `dist/`. Vitest is now in `code-standards.md`.
- 2026-12-15 · `DependencyStatus` + `HealthResponse` live in `libs/shared` · `/health` contract is used by both APIs and the web app, and contracts must not be duplicated.
- 2026-12-15 · Host ports: Redis `6380`, S3 `8334` (containers keep 6379 / 8333); all infra bound to `127.0.0.1` · avoids clashes with other local stacks.
- 2026-12-15 · Mongo service has a fixed `hostname: mongodb` · atlas-local stores the hostname in its replica-set config; a changed hostname makes the container crash on restart.
- 2026-12-15 · Each Nest app validates only the env vars it uses now (`MONGO_URI`, `REDIS_URL`, port); later features add theirs. `.env.example` already lists them all. `/health` always returns HTTP 200; the body says `up`/`down`.
- 2026-12-15 · No `tsconfig.base.json` (was in the plan): each CLI-generated tsconfig is already strict, a shared base added nothing.

- 2026-12-15 · Shared API contracts are **interfaces** in `libs/shared` (`api.ts`, `errors.ts`, `files.ts`); core-api's `class-validator` DTO classes `implements` them · keeps the shared lib dependency-free for Angular. Approved by user.
- 2026-12-15 · Chat title starts as "New chat" and becomes the file name at `upload-url` · the chat exists before the file.
- 2026-12-15 · `upload-url` attaches the file to the chat with a conditional update (`fileId: null`); `confirm` moves the file `uploading → processing` conditionally; `ingest` jobs use `jobId = fileId` · no double attach / double confirm / duplicate job.
- 2026-12-15 · Presigned URL signs `content-type` and `content-length` as headers; S3 rejects other types/sizes (403). `confirm` re-checks size + type via HEAD. S3 client uses `requestChecksumCalculation: WHEN_REQUIRED` (default checksums break browser PUTs).
- 2026-12-15 · Web uses `provideHttpClient(withXhr())` · Angular's fetch backend can't report upload progress.
- 2026-12-15 · SeaweedFS CORS pinned with `-s3.allowedOrigins=http://localhost:4200` (default was `*`).
- 2026-12-15 · New env vars: `DEFAULT_USER_ID`, `MAX_FILE_SIZE_MB` (default 20).
- 2026-12-16 · `upload-url` replaces a chat's file only while it is `uploading` (failed/abandoned upload); the old record and S3 object are deleted (`FilesService.discardUpload`, conditional on `uploading`). Any later status → `CHAT_ALREADY_HAS_FILE`. Approved by user.
- 2026-12-16 · Browser refuses non-PDF and oversized files before any API call. The limit is `MAX_UPLOAD_SIZE_MB` in `apps/web/src/app/upload/upload-limits.ts`, which must match `MAX_FILE_SIZE_MB` in `.env` (no config endpoint, so it can't be read at runtime); core-api stays the authority. The send flow reuses a chat whose earlier attempt failed. Approved by user.

- 2026-12-16 · **Mongoose schemas live in `libs/db` (`@app/db`)**, shared by core-api and the worker (chat-service later). `@nestjs/mongoose`/`mongoose` are peer dependencies so every app uses one mongoose instance. Approved by user. Now in `code-standards.md`.
- 2026-12-16 · Root `build:shared` replaced by `build:libs` (shared, then db); `npm test` runs workspaces with `--if-present`.
- 2026-12-16 · `gemini-embedding-001` vectors are L2-normalized in the provider: Google's docs say only the 3072-dim output is normalized. Task type `RETRIEVAL_DOCUMENT` (queries will use `RETRIEVAL_QUERY`). Batch size 50: the docs give no per-request limit for 001.
- 2026-12-16 · Embeddings are computed before the old chunks are deleted, so a failed attempt keeps the previous state. Chunks have a unique `{fileId, chunkIndex}` index.
- 2026-12-16 · Missing file and PDFs without text are permanent failures (BullMQ `UnrecoverableError`, no retries; error shown on the file). Other errors are retried (3 attempts, exponential backoff from core-api's queue options), then the file gets a generic error message; details stay in the worker log.

- 2026-12-16 · **Whoever changes a status in MongoDB publishes it** (user decision, `architecture.md` A10): the worker publishes `status` ready/failed itself; the answer processor never publishes status. Publishing happens after the Mongo write, and `failed` only if the file was actually marked.
- 2026-12-16 · Pub/Sub wire format is one JSON `SseEvent` per message, via `encodeChatEvent`/`decodeChatEvent` in `libs/shared` (malformed or unknown messages are dropped).
- 2026-12-16 · chat-service uses three Redis connections: BullMQ's own, `REDIS_CLIENT` (health), and a dedicated `REDIS_SUBSCRIBER` (a subscribed connection can't run other commands).
- 2026-12-16 · SSE stream subscribes to Redis before reading the current status from Mongo, so an update between the two can't be lost (at worst it arrives twice).
- 2026-12-16 · `libs/shared` tests switched from `node:test` to Vitest (Node's type stripping can't run TS enums). No `vitest.config.ts`: defaults suffice.
- 2026-12-16 · chat-service has its own copy of `HttpExceptionFilter` and `ObjectIdParams` (same `{code, message}` shape as core-api) · a shared Nest lib for two small files wasn't worth a new package now.
- 2026-12-16 · Web: EventSource's own connection-error event and the server `error` event share one listener name; they are told apart by whether the event is a `MessageEvent` (server events carry data). The browser's built-in reconnect is used; after it, the page reloads state from core-api.

- 2026-12-16 · **Gemini embedding provider lives in `libs/providers` (`@app/providers`)**, used by the worker and chat-service so documents and questions always share model, dimensions and normalization. `@google/genai` and `@nestjs/*` are peer dependencies; chat-service now depends on `@google/genai` ^3.10.0 (for the LLM provider). Approved by user; in `code-standards.md`.
- 2026-12-16 · Citations carry `ref` (the `[n]` marker) in `libs/shared` and `libs/db`; `/ask` returns 202 + the saved `MessageDto`. Approved by user; in `architecture.md`.
- 2026-12-16 · `toMessageDto` moved from core-api to `libs/db` so core-api and chat-service share one mapping.
- 2026-12-16 · Token/citations/done events carry the **assistant** message id (generated before streaming); the `error` event carries the **question** id (the message marked `failed`).
- 2026-12-16 · After the question is taken, any failure marks it `failed`, publishes `error` (`ANSWER_FAILED`) and fails the job without retries (BullMQ `UnrecoverableError`): a retry would stream the tokens twice. Errors before the take are retried. Retry-before-streaming is feature 07.
- 2026-12-16 · `MongoVectorStore.search` waits (500 ms × up to 20) when the search is empty but the file has chunks: Atlas Search indexes new chunks asynchronously, so the question sent with an upload otherwise ran before its chunks were searchable and got "I don't know". Seen in the real run (1–2 retries).
- 2026-12-16 · "I don't know" text is exactly `I don't know.` (constant shared by the threshold path and the prompt rule). With `MIN_RELEVANCE_SCORE=0` an empty search is the only no-LLM path; uncovered questions rely on the prompt rule.
- 2026-12-16 · The web shows the streamed text until the saved message (with citations) is loaded after `done`; the `citations` event isn't used directly.

- 2026-12-16 · **LLM is `gemini-3.5-flash-lite`** (user decision, `architecture.md` §9, `.env.example`): `gemini-flash-latest` and `gemini-2.5-flash` return 404 for this key/SDK, `gemini-3.8-flash` took ~60 s then 503 on the free tier; Flash-Lite answered in 1–4 s.

- 2026-12-16 · **Rewrite-failure acceptance criterion is met by unit tests only** (LLM mocked: rejected call and empty rewrite both fall back to the original question and still answer); no test hook or env flag to force it. User decision. (A real 503 on a rewrite call also fell back correctly during the run.)
- 2026-12-16 · History = answered messages only (failed questions are skipped) created before the question; `CHAT_HISTORY_LIMIT=0` turns history and rewriting off. The history goes into the answer prompt as a "Conversation so far" section; a system rule says facts come only from the sources.
- 2026-12-16 · `CHAT_HISTORY_LIMIT` is optional in chat-service (default 6) so existing `.env` files keep working; every other variable is required.
- 2026-12-16 · The retrieval log line now includes the question and the search query text (architecture: "log each question"); file content is still never logged.

## Known issues / blockers

- If `MAX_FILE_SIZE_MB` in `.env` is lowered below the web limit, the server's rejection comes after the chat is created; the chat is then reused on the next attempt in the same page, but a reload leaves an empty "New chat".
- An invalid/missing Gemini key (HTTP 400) is retried like a temporary error (3 attempts, ~15 s) before failing. Could be made permanent later.
- Local dev data now holds ~11 test chats from verification (incl. `manual.pdf` chats with answers) and their PDFs, plus the user's own chats.
- Gemini `gemini-3.5-flash-lite` returns transient `503 high demand` on the free tier (seen twice during the feature 06 run): an answer call fails the question; a rewrite call falls back. Retry before streaming is feature 07.
- Vector scores are not well separated on the test PDF: covered questions scored 0.80–0.84, an off-topic one 0.72, an uncovered on-topic one 0.83. A useful `MIN_RELEVANCE_SCORE` needs the feature 08 eval set.
- Citations cite the whole chunk (small pages become one chunk, e.g. "p. 2, lines 1–21"), and the snippet is the start of the chunk, not the cited sentence.
- A crash or restart mid-answer leaves the question `answering` forever (no recovery); stopping chat-service waits for the active LLM call to finish (graceful BullMQ shutdown). Feature 07 territory.
- An SSE client connecting while chat-service shuts down logs a `Connection is closed` error from the Redis subscriber.
- core-api doesn't publish `processing` (only the worker publishes, per A10), so a page opened while the file is still `uploading` won't see `processing` live; it updates on `ready`/`failed`.
- `npm install` reports 2 low-severity audit findings (not investigated) and 4 install scripts not approved by npm's `allowScripts` (esbuild, lmdb, msgpackr-extract, @parcel/watcher); builds work without them.

## Notes for the next run

- **Out of scope, noted for later:** chat deletion (chat + its file, messages, chunks and S3 object). Would clean up empty or unwanted chats.
- Health unit tests log expected `WARN` lines (the "down" cases): not failures.
- Start scripts build `libs/shared` first; after changing shared types while an app is running, run `npm run build:libs`.
- `ng test` for web runs once (`--watch=false`).
- When testing the API from zsh, don't put curl flags in variables (zsh doesn't word-split them); use a bash script or quote each flag.
- UI verification used `playwright-core` installed in a scratch folder (not a project dependency) with the cached Chromium in `~/Library/Caches/ms-playwright`.
