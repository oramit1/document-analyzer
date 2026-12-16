# AI Document Analyzer

Chat with a PDF: answers come only from the file, with page + line citations.
Architecture and conventions live in [`context/`](context/).

## Layout

| Path                    | What                                                                  |
| ----------------------- | --------------------------------------------------------------------- |
| `apps/web`              | Angular client (port 4200)                                            |
| `apps/core-api`         | NestJS: chats, uploads (port 3000)                                    |
| `apps/chat-service`     | NestJS: SSE + answers (port 3001)                                     |
| `apps/ingestion-worker` | NestJS worker, no HTTP                                                |
| `libs/shared`           | Shared contracts (`@app/shared`): enums, queues, channels, SSE events |
| `libs/db`               | Mongoose schemas (`@app/db`): chats, files, messages, chunks          |
| `libs/providers`        | Shared provider implementations (`@app/providers`): Gemini embeddings |

## Prerequisites

- Node.js 24+ and npm 11+
- Docker with Compose v2
- Free ports: 3000, 3001, 4200 (apps) and 27017, 6380, 8334 (infrastructure)

## Setup

```bash
cp .env.example .env      # local defaults; add GEMINI_API_KEY when a feature needs it
docker compose up -d      # MongoDB (with vector search), Redis, S3 (SeaweedFS) + bucket
npm install               # installs every workspace
```

Local infrastructure:

| Service | Host address            | Notes                                                               |
| ------- | ----------------------- | ------------------------------------------------------------------- |
| MongoDB | `localhost:27017`       | `mongodb/mongodb-atlas-local` (supports vector search)              |
| Redis   | `localhost:6380`        | Mapped to 6380 to avoid clashing with other local Redis instances   |
| S3      | `http://localhost:8334` | SeaweedFS, S3-compatible; creates the `S3_BUCKET` bucket on startup |

## Run

Each app runs in its own terminal (each script builds `libs/shared`, `libs/db` and `libs/providers` first).
The worker needs `GEMINI_API_KEY` in `.env` to embed uploaded PDFs:

```bash
npm run start:core-api       # http://localhost:3000/health
npm run start:chat-service   # http://localhost:3001/health
npm run start:worker         # logs MongoDB + Redis connections
npm run start:web            # http://localhost:4200
```

The web dev server proxies `/api/*` (prefix stripped): `/api/chats/*/events` and
`/api/chats/*/ask` go to chat-service, everything else to core-api (`apps/web/proxy.conf.json`).

## Quality

```bash
npm run build          # every workspace
npm run lint           # ESLint, whole repo
npm test               # unit tests, every workspace
npm run format:check   # Prettier
npm run test:e2e -w core-api -w chat-service   # HTTP tests for /health (no infrastructure needed)
```
