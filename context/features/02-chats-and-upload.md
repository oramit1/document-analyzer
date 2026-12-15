# Feature 02: Chats & upload

## Goal
A user can create a chat, upload a PDF straight to S3 together with a first question, and the file is queued for ingestion.

## Scope
- **core-api**
  - Mongoose schemas `Chat`, `File`, `Message` exactly as in `architecture.md` §7 (with `userId` = `DEFAULT_USER_ID` from config, timestamps, indexes).
  - Endpoints from `architecture.md` §8: `POST /chats`, `GET /chats`, `GET /chats/:id`, `GET /chats/:id/messages`, `POST /chats/:id/file/upload-url`, `POST /chats/:id/file/confirm`.
  - `upload-url`: creates `File {status: uploading}`, returns `{fileId, uploadUrl}` (presigned PUT, `application/pdf` only, expires in 5 min). Rejects when the chat already has a file or when `sizeBytes > MAX_FILE_SIZE_MB`.
  - `confirm {fileId, question?}`: checks the object exists in S3, sets `status: processing`, saves the question as `Message {role: user, status: pending}`, enqueues `ingest {fileId}` (BullMQ, attempts + backoff).
  - DTO validation, global exception filter `{code, message}`.
- **web**: a ChatGPT-style layout (layout and feel only; no OpenAI names, logos or assets)
  - **App shell:** left sidebar (~260px) + main chat area. Sidebar collapses on screens < 768px (toggle button).
  - **Sidebar:** "New chat" button at the top, then the chat list (newest first, chat title = file name, active chat highlighted). Clicking a chat opens it.
  - **Empty / new chat:** centered heading ("Upload a PDF and ask a question") with the composer in the middle of the screen.
  - **Composer** (bottom of the main area, centered, max ~768px wide, rounded): attach button (paperclip, PDF only) + auto-growing textarea + send button. The attached PDF appears as a chip above the textarea (file name, size, remove ✕). Enter sends, Shift+Enter adds a new line. Send is disabled until there's a PDF and a question.
  - **Send flow:** create chat → get URL → PUT to S3 (show upload progress on the chip) → confirm → the URL changes to `/chats/:id` and the composer moves to the bottom.
  - **Chat view:** one centered column (max ~768px). File card at the top (PDF icon, file name, status badge: uploading / processing / ready / failed; loaded once, no live updates yet). User messages right-aligned in a soft rounded bubble; assistant messages left-aligned without a bubble. Auto-scroll to the latest message.
  - **Style:** clean and minimal, neutral greys, one system font, generous spacing, subtle borders. Light theme only for now. Plain CSS/SCSS, no UI library.
  - Loading (skeleton rows in the sidebar), empty and error states (inline error under the composer).

## Out of scope
- Processing the job (a log line in the worker that it received the job is enough).
- SSE / live status, asking questions after upload, answers.

## Acceptance criteria
- [ ] Uploading a PDF from the UI stores it in SeaweedFS (local S3) under `files/<fileId>.pdf`
- [ ] After confirm: file `processing`, pending user message saved, `ingest` job received by the worker (log)
- [ ] Non-PDF or oversized files are rejected with a clear error
- [ ] Chat list shows created chats; opening one shows file status and the question
- [ ] The UI follows the ChatGPT-style layout above: sidebar + centered conversation + bottom composer with PDF chip, collapsible sidebar on mobile width
- [ ] Unit tests for the chats and files services
- [ ] Build, lint and tests pass for every app touched

## Technical notes
- The local S3 (SeaweedFS) needs CORS for browser PUT from `localhost:4200`; S3 client with `forcePathStyle: true`.
- Contracts only from `libs/shared`.

## Open questions
- None.