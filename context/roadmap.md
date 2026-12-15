# Roadmap

Built feature by feature. Each feature is one spec file in `context/features/`, small enough for one working session (~30–60 min), and ends with something you can run and see.

| # | Feature | Delivers | Done when |
|---|---|---|---|
| 01 | Project setup | Monorepo, 4 apps + `libs/shared` scaffolded, Docker Compose (MongoDB, Redis, SeaweedFS), config, health checks | Everything starts locally; the web app shows the Core API health status |
| 02 | Chats & upload | Core API chats CRUD, presigned upload URL, upload confirm (+ pending question), `ingest` job enqueued. Web: chat list, new chat, upload | A PDF uploaded from the UI lands in local S3 (SeaweedFS); the file is `processing`; the job is in the queue |
| 03 | Ingestion pipeline | Worker: download → parse (`pdfjs-dist`) → rebuild lines → chunk → embed (Gemini) → save chunks → `ready`/`failed` | Uploading a PDF ends with chunks + vectors in MongoDB and `status: ready` |
| 04 | Live status (SSE) | Chat service: `GET /chats/:id/events`, Redis Pub/Sub delivery, `answer` job created by the worker. Web: live file status | The UI changes from "processing" to "ready" without refresh |
| 05 | Answering (RAG) | Vector index + search, "I don't know" threshold, prompt, Gemini streaming, citations, `POST /chats/:id/ask`, pending question answered. Web: streamed answer with citations | Upload + question → streamed answer with page/line citations; a question not covered by the file → "I don't know" |
| 06 | Follow-ups & history | Chat history in the prompt, follow-up rewriting, reopen a chat with its messages | Follow-up questions work; reopening a chat shows its history |
| 07 | Reliability & observability | LLM timeouts, retry before streaming, cancel on disconnect, concurrency limit, logs for question/chunks/scores/answer, token + cost logging | Killing the client mid-answer cancels the LLM call; every answer is logged with usage |
| 08 | Evaluation | Eval set (answerable + unanswerable questions), script that reports accuracy, "I don't know" rate and citation accuracy; threshold tuned | One command prints the eval report; threshold set from its results |

## Working order per feature

1. Write the spec from `features/_template.md` (10 min).
2. Agent run: plan → approve → build (30–40 min).
3. Review, run it yourself, commit (10 min).
4. Agent updates `progress-tracker.md`.