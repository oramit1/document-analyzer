# Feature 03: Ingestion pipeline

## Goal
The worker turns an uploaded PDF into searchable chunks with exact page/line positions and vectors.

## Scope
- **ingestion-worker**: processor for `ingest {fileId}`:
  1. Load the file, download the PDF from S3.
  2. Parse with `PdfJsParser` (`pdfjs-dist`): per page, group text items by y-coordinate into lines, sort each line by x, number lines from 1.
  3. Chunk per `architecture.md` §9: whole lines, one page per chunk, ~`CHUNK_TARGET_TOKENS` tokens (estimate 1 token ≈ 4 chars), `CHUNK_OVERLAP_LINES` overlap.
  4. Embed with `GeminiEmbeddingProvider` (`gemini-embedding-001`, `EMBEDDING_DIMENSIONS`), in batches; `429` → throw so BullMQ retries with backoff.
  5. Save `Chunk` documents (schema per §7, `embeddingModel` set), update `File` (`pageCount`, `embeddingModel`, `status: ready`).
  6. On the final failed attempt: `status: failed` + `error`, and the pending message becomes `failed`.
- Interfaces `PdfParser`, `EmbeddingProvider` with injection tokens; Gemini key from config.
- Idempotent: re-running a job deletes the file's existing chunks first.

## Out of scope
- Vector search index, the `answer` job, SSE, any UI change.

## Acceptance criteria
- [ ] Uploading a text PDF ends with chunks in MongoDB (text, page, startLine, endLine, 768-dim embedding) and `status: ready`
- [ ] A chunk's `startLine`–`endLine` on its page matches the text in the PDF (checked on a sample file)
- [ ] A forced failure ends with `status: failed` after retries
- [ ] Unit tests for line rebuilding and chunking (pure functions, no PDF needed)
- [ ] Build, lint and tests pass

## Technical notes
- Use the `pdfjs-dist` legacy build for Node.
- Keep line rebuilding and chunking as pure functions; they're the most tested logic in the project.