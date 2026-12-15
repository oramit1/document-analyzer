# Progress Tracker

The agent updates this file at the end of every run. Keep it short: it's a working log, not documentation.

## Current status

- **Current feature:** `context/features/03-ingestion-pipeline.md`
- **State:** ready to start (feature 02 merged into `dev`)
- **Last updated:** 2026-12-16

## Done (newest first)

| Date | Feature | What was done | Notes |
|---|---|---|---|
| 2026-12-16 | 02 chats & upload (follow-up) | Browser checks PDF type + size before creating a chat; send flow reuses the chat of a failed attempt; `upload-url` replaces a file still `uploading` (old record + S3 object deleted); local dev data wiped (`docker compose down -v` + `up`, approved) | Replacement verified against real S3 on a scratch DB, then cleaned up; merged into `dev` |
| 2026-12-15 | 02 chats & upload | core-api: Chat/File/Message schemas + indexes, 6 endpoints, presigned PUT (type + exact length signed, 5 min), confirm (HEAD check → `processing` → pending question → `ingest` job, 3 attempts, exponential backoff), `{code, message}` filter, ValidationPipe. Worker: `ingest` processor that only logs. Web: ChatGPT-style shell (sidebar, new chat, composer with PDF chip + progress, chat view, file card, mobile drawer). Health placeholder page removed (approved) | All acceptance criteria verified via curl + headless Chromium; 49 unit/component tests |
| 2026-12-15 | 01 project setup | npm workspaces monorepo; web (Angular 22), core-api / chat-service / ingestion-worker (NestJS 12) scaffolded with official CLIs; `libs/shared` contracts; docker compose (atlas-local, Redis, SeaweedFS); config validation; `/health` on both APIs; worker startup connection logs; dev-server proxy; placeholder page; root ESLint + Prettier; README | All acceptance criteria verified locally; build, lint, tests pass |
| 2026-12-15 | setup | Context files, roadmap and feature 01 spec created | — |

## Next steps

1. Build feature 03 (ingestion pipeline): plan first, then approval.

## Decisions made during work

- 2026-12-15 · **S3 store is SeaweedFS (`chrislusf/seaweedfs`, `weed mini -bucket=…`) instead of MinIO** · MinIO no longer publishes pullable Docker images. Approved by user. Bucket is created by SeaweedFS on startup instead of a separate one-off container. `code-standards.md` already updated by the user.
- 2026-12-15 · Removed NestJS 12 scaffold extras: `@nestjs/observe` (telemetry), `@nestjs/mau` + `deploy` script, per-app `AGENTS.md`/`CLAUDE.md`, oxlint configs, generated per-app READMEs · approved by user; only root `CLAUDE.md` + `/context` instruct agents.
- 2026-12-15 · NestJS 12 apps are ESM and test with **Vitest** (scaffold default; relative imports end in `.js`). `libs/shared` is ESM, built with `tsc` to `dist/`, tested with Node's built-in test runner. Vitest is now in `code-standards.md`.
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

## Known issues / blockers

- If `MAX_FILE_SIZE_MB` in `.env` is lowered below the web limit, the server's rejection comes after the chat is created; the chat is then reused on the next attempt in the same page, but a reload leaves an empty "New chat".
- Worker's `ingest` processor only logs (feature 03 replaces it); files uploaded before feature 03 stay `processing`.
- `npm install` reports 2 low-severity audit findings (not investigated) and 4 install scripts not approved by npm's `allowScripts` (esbuild, lmdb, msgpackr-extract, @parcel/watcher); builds work without them.

## Notes for the next run

- **Out of scope, noted for later:** chat deletion (chat + its file, messages, chunks and S3 object). Would clean up empty or unwanted chats.
- Health unit tests log expected `WARN` lines (the "down" cases): not failures.
- Start scripts build `libs/shared` first; after changing shared types while an app is running, run `npm run build:shared`.
- `ng test` for web runs once (`--watch=false`).
- When testing the API from zsh, don't put curl flags in variables (zsh doesn't word-split them); use a bash script or quote each flag.
- UI verification used `playwright-core` installed in a scratch folder (not a project dependency) with the cached Chromium in `~/Library/Caches/ms-playwright`.
