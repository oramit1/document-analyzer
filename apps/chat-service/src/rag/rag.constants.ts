/** Atlas Vector Search index on `chunks.embedding`, filtered by `fileId`. */
export const VECTOR_INDEX_NAME = 'chunks_embedding_vector';
export const VECTOR_SIMILARITY = 'cosine';
// MongoDB recommends 10–20× the result count as candidates for good recall.
export const VECTOR_CANDIDATES_PER_RESULT = 20;
// Atlas Search indexes new chunks asynchronously (about a second locally): a question asked as
// soon as a file is ready can run before its chunks are searchable. Wait up to ~10 s for them.
export const INDEX_SYNC_RETRY_DELAY_MS = 500;
export const INDEX_SYNC_MAX_ATTEMPTS = 20;

/** Exact reply when the sources don't cover the question (also asked of the LLM). */
export const I_DONT_KNOW_ANSWER = "I don't know.";
export const ANSWER_FAILED_MESSAGE = 'The answer could not be generated. Please try again.';
export const SNIPPET_MAX_CHARS = 240;
