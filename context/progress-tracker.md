# Progress Tracker

The agent updates this file at the end of every run. Keep it short: it's a working log, not documentation.

## Current status

- **Current feature:** `context/features/01-project-setup.md`
- **State:** done (awaiting review + commit)
- **Last updated:** 2026-12-15

## Done (newest first)

| Date | Feature | What was done | Notes |
|---|---|---|---|
| 2026-12-15 | 01 project setup | npm workspaces monorepo; web (Angular 22), core-api / chat-service / ingestion-worker (NestJS 12) scaffolded with official CLIs; `libs/shared` contracts; docker compose (atlas-local, Redis, SeaweedFS); config validation; `/health` on both APIs; worker startup connection logs; dev-server proxy; placeholder page; root ESLint + Prettier; README | All acceptance criteria verified locally; build, lint, tests pass |
| 2026-12-15 | setup | Context files, roadmap and feature 01 spec created | — |

## Next steps

1. Review and commit feature 01.
2. Write the spec for feature 02 (chats & upload), see `roadmap.md`.
3. Approve or reject the proposed `code-standards.md` change below (Vitest).

## Decisions made during work

- 2026-12-15 · **S3 store is SeaweedFS (`chrislusf/seaweedfs`, `weed mini -bucket=…`) instead of MinIO** · MinIO no longer publishes pullable Docker images. Approved by user. Bucket is created by SeaweedFS on startup instead of a separate one-off container. `code-standards.md` already updated by the user.
- 2026-12-15 · Removed NestJS 12 scaffold extras: `@nestjs/observe` (telemetry), `@nestjs/mau` + `deploy` script, per-app `AGENTS.md`/`CLAUDE.md`, oxlint configs, generated per-app READMEs · approved by user; only root `CLAUDE.md` + `/context` instruct agents.
- 2026-12-15 · NestJS 12 apps are ESM and test with **Vitest** (scaffold default; relative imports end in `.js`). `libs/shared` is ESM, built with `tsc` to `dist/`, tested with Node's built-in test runner. *Proposed change: mention Vitest in `code-standards.md` → Testing.*
- 2026-12-15 · `DependencyStatus` + `HealthResponse` live in `libs/shared` · `/health` contract is used by both APIs and the web app, and contracts must not be duplicated.
- 2026-12-15 · Host ports: Redis `6380`, S3 `8334` (containers keep 6379 / 8333); all infra bound to `127.0.0.1` · avoids clashes with other local stacks.
- 2026-12-15 · Mongo service has a fixed `hostname: mongodb` · atlas-local stores the hostname in its replica-set config; a changed hostname makes the container crash on restart.
- 2026-12-15 · Each Nest app validates only the env vars it uses now (`MONGO_URI`, `REDIS_URL`, port); later features add theirs. `.env.example` already lists them all. `/health` always returns HTTP 200; the body says `up`/`down`.
- 2026-12-15 · No `tsconfig.base.json` (was in the plan): each CLI-generated tsconfig is already strict, a shared base added nothing.

## Known issues / blockers

- On this machine port 3000 is used by another project's Next.js dev server; stop it before `npm run start:core-api` (verification ran core-api with `CORE_API_PORT=3010`).
- `npm install` reports 2 low-severity audit findings (not investigated) and 4 install scripts not approved by npm's `allowScripts` (esbuild, lmdb, msgpackr-extract, @parcel/watcher); builds work without them.

## Notes for the next run

- Health unit tests log expected `WARN` lines (the "down" cases): not failures.
- Start scripts build `libs/shared` first; after changing shared types while an app is running, run `npm run build:shared`.
- `ng test` for web runs once (`--watch=false`).
