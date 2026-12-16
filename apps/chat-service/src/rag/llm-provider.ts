export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmPrompt {
  system: string;
  user: string;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
}

/** One streamed piece of the answer; `usage` is the running total when the provider reports it. */
export interface LlmStreamPart {
  text: string;
  usage: LlmUsage | null;
}

export interface LlmResult {
  text: string;
  usage: LlmUsage | null;
}

export interface LlmProvider {
  readonly model: string;
  stream(prompt: LlmPrompt): AsyncIterable<LlmStreamPart>;
  /** One short, non-streamed call (e.g. rewriting a follow-up question). */
  generate(prompt: LlmPrompt): Promise<LlmResult>;
}
