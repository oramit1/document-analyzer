# Feature 01: Project setup

## Goal
A runnable skeleton: all apps start locally against local infrastructure, sharing one types library, so every later feature only adds business logic.

## Scope
- **Monorepo** with npm workspaces at the root (`apps/*`, `libs/*`), as described in `code-standards.md` → Repository structure.
- **Apps scaffolded** with their official CLIs:
  - `apps/web`: Angular (standalone, routing)
  - `apps/core-api`: NestJS, port `3000`
  - `apps/chat-service`: NestJS, port `3001`
  - `apps/ingestion-worker`: NestJS standalone application (no HTTP server)
- **`libs/shared`**: TypeScript library imported by all apps, containing only the contracts from `architecture.md` §7–8:
  - enums `FileStatus`, `MessageStatus`, `MessageRole`
  - queue names (`INGEST_QUEUE`, `ANSWER_QUEUE`) and job payload types
  - `chatChannel(chatId)` helper for Pub/Sub
  - SSE event types (`status`, `token`, `citations`, `done`, `error`)
- **Docker Compose** (`docker-compose.yml`): MongoDB with vector search support (`mongodb/mongodb-atlas-local`), Redis, MinIO, plus a one-off step that creates the S3 bucket.
- **Config**: `@nestjs/config` with validation in each NestJS app; root `.env.example` listing every variable (Mongo URI, Redis URL, S3 endpoint/keys/bucket, Gemini key, and the config values in `architecture.md` §9). `.env` is git-ignored.
- **Health checks**:
  - `GET /health` on core-api and chat-service returns `{ status, mongo, redis }`
  - ingestion-worker logs on startup that it connected to MongoDB and Redis
- **Local gateway**: Angular dev-server proxy (`proxy.conf.json`) routing `/api/chats/*/events` and `/api/chats/*/ask` → chat-service, all other `/api/*` → core-api.
- **Web placeholder page** showing the Core API health status (fetched through the proxy).
- ESLint + Prettier configured at the root; npm scripts at the root to start each app.
- `README.md` with: prerequisites, `docker compose up`, `npm install`, how to start each app.

## Out of scope
- Any business logic, endpoints other than `/health`, Mongoose schemas, queue processors, SSE endpoints, real UI.
- Nginx / production deployment, CI.
- Calling Gemini or S3 from code.

## Acceptance criteria
- [ ] `docker compose up -d` starts MongoDB, Redis and MinIO; the bucket exists
- [ ] `npm install` at the root installs all workspaces
- [ ] Each app starts with one root npm script
- [ ] `GET /health` on core-api and chat-service reports `mongo: up`, `redis: up`
- [ ] The worker logs successful MongoDB and Redis connections
- [ ] The web app at `localhost:4200` shows the Core API health status through the proxy
- [ ] Every app imports at least one type from `libs/shared`
- [ ] `.env.example` lists every variable; no secrets committed
- [ ] Build and lint pass for every app

## Technical notes
- Contracts: `architecture.md` §7 (data model enums), §8 (queues, channels, SSE events), §9 (config variables).
- Ports: web `4200`, core-api `3000`, chat-service `3001`.
- Use the latest stable versions of Angular and NestJS; add dependencies only for what this feature needs.

## Open questions
- None.