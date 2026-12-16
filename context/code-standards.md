# Code Standards

## 1. Tech stack

| Layer | Choice |
|---|---|
| Language | TypeScript (strict) everywhere |
| Frontend | Angular (latest stable): standalone components, signals |
| Backend | NestJS: `core-api`, `chat-service`, `ingestion-worker` |
| Database | MongoDB + Mongoose (`@nestjs/mongoose`), vector search index on `chunks.embedding` |
| Queues | Redis + BullMQ (`@nestjs/bullmq`) |
| Events | Redis Pub/Sub (separate Redis connection from BullMQ) |
| Files | S3 (AWS SDK v3, presigned URLs) |
| Streaming | Server-Sent Events (NestJS `@Sse()` / client `EventSource`) |
| LLM + embeddings | Google Gemini API via the official Google Gen AI JS SDK (`@google/genai`), wrapped in `GeminiLlmProvider` / `GeminiEmbeddingProvider` |
| PDF parsing | `pdfjs-dist`, wrapped in `PdfJsParser` (implements `PdfParser`) |
| Local dev | Docker Compose: MongoDB (image with vector search, e.g. `mongodb/mongodb-atlas-local`), Redis, SeaweedFS (`chrislusf/seaweedfs`, S3-compatible; MinIO's official images are no longer pullable) |
| Quality | ESLint + Prettier |

## 2. Repository structure

```
apps/
  web/                 Angular client
  core-api/            NestJS
  chat-service/        NestJS
  ingestion-worker/    NestJS (no HTTP)
libs/
  shared/              shared types: DTOs, enums, SSE event types, queue payloads
  db/                  Mongoose schemas + models shared by core-api, chat-service and ingestion-worker
  providers/           external provider implementations shared by several apps (e.g. Gemini embeddings)
context/               agent context (read first)
  features/            one spec file per feature
docker-compose.yml
.env.example
```

Shared contracts (DTOs, queue payloads, SSE events, enums like `FileStatus`) live **only** in `libs/shared`. Mongoose schemas live **only** in `libs/db`. Never duplicate either in an app.

## 3. General TypeScript

- `strict: true`. No `any`; use `unknown` and narrow it.
- Named exports only. One main class/component per file.
- Small functions with one job. Early returns over nested `if`s.
- `async/await` only, no `.then()` chains. Never leave a promise unhandled.
- No magic strings/numbers: use enums and constants (queue names, channel names, statuses, limits).
- Comments explain *why*, not *what*.

## 4. Naming

| Thing | Convention | Example |
|---|---|---|
| Files | kebab-case + type suffix | `chat.service.ts`, `upload-url.dto.ts` |
| Classes, types, enums | PascalCase | `ChatService`, `FileStatus` |
| Variables, functions | camelCase | `getChatById` |
| Constants | UPPER_SNAKE_CASE | `INGEST_QUEUE` |
| Mongo collections / fields | plural lowercase / camelCase | `chunks`, `startLine` |
| REST paths | plural nouns, kebab-case | `/chats/:id/file/upload-url` |

## 5. NestJS

- One module per domain (`chats`, `files`, `messages`, `rag`, `ingestion`).
- Controllers are thin: validate, call a service, return. All logic lives in services.
- Every request body/param is a DTO validated with `class-validator` (global `ValidationPipe`, `whitelist: true`).
- Database access only through Mongoose models injected into services.
- External providers sit behind interfaces with an injection token (`LlmProvider`, `EmbeddingProvider`, `PdfParser`, `VectorStore`). Business code never imports a provider SDK directly.
- Config through `@nestjs/config`, validated at startup. All env vars are documented in `.env.example`.
- Errors: throw Nest HTTP exceptions in controllers/services; one global exception filter returns `{ code, message }`.
- Logging: Nest `Logger` with context. Log job ids, chatId, fileId, messageId. Never log file content or secrets.

## 6. Queues, events and SSE

- Queue names, job payload types, channel names and SSE event types come from `libs/shared`.
- Job handlers are **idempotent** (safe to run twice) and update status in MongoDB before any publish.
- BullMQ jobs: explicit `attempts` + exponential `backoff`; on the final failure set the entity to `failed`.
- MongoDB is the source of truth; Pub/Sub only delivers. A client that reconnects reloads state from the API.
- SSE: send a heartbeat comment every ~15s; clean up subscriptions when the client disconnects.

## 7. MongoDB

- Schemas defined in code (Mongoose). Every schema has `userId` and timestamps.
- No unbounded arrays inside documents (messages and chunks are their own collections).
- Indexes declared in the schema, matching the queries in `architecture.md`.
- State changes that must happen once use atomic updates with a condition (e.g. `status: pending` → `answering`).

## 8. Angular

- Standalone components, `ChangeDetectionStrategy.OnPush`, signals for state, built-in control flow (`@if`, `@for`).
- Feature folders: `chats/`, `chat/`, `upload/`. Shared UI in `shared/`.
- HTTP only through services; components never call `HttpClient` directly.
- One service wraps `EventSource` per chat and exposes typed events.
- Typed reactive forms. Show loading, empty and error states for every async view.

## 9. Testing

- Unit tests for services and pure logic (chunking, line rebuilding, prompt building, citation mapping): highest priority.
- Mock external providers through their interfaces; never call real LLM/S3 in unit tests.
- Test files sit next to the code: `*.spec.ts`.
- Test runner: **Vitest** in every app (web and NestJS apps), one root script runs all tests.

## 10. Git

- Conventional commits: `feat:`, `fix:`, `refactor:`, `test:`, `chore:`, `docs:`.
- One feature per branch: `feature/<feature-file-name>`.