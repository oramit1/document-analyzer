import { GoogleGenAI, type GenerateContentResponseUsageMetadata } from '@google/genai';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LlmPrompt, LlmProvider, LlmResult, LlmStreamPart, LlmUsage } from './llm-provider.js';

@Injectable()
export class GeminiLlmProvider implements LlmProvider {
  private readonly client: GoogleGenAI;
  readonly model: string;

  constructor(config: ConfigService) {
    this.client = new GoogleGenAI({ apiKey: config.getOrThrow<string>('GEMINI_API_KEY') });
    this.model = config.getOrThrow<string>('LLM_MODEL');
  }

  async *stream(prompt: LlmPrompt): AsyncIterable<LlmStreamPart> {
    const response = await this.client.models.generateContentStream({
      model: this.model,
      contents: prompt.user,
      config: { systemInstruction: prompt.system },
    });
    for await (const chunk of response) {
      yield { text: chunk.text ?? '', usage: toUsage(chunk.usageMetadata) };
    }
  }

  async generate(prompt: LlmPrompt): Promise<LlmResult> {
    const response = await this.client.models.generateContent({
      model: this.model,
      contents: prompt.user,
      config: { systemInstruction: prompt.system },
    });
    return { text: response.text ?? '', usage: toUsage(response.usageMetadata) };
  }
}

function toUsage(metadata: GenerateContentResponseUsageMetadata | undefined): LlmUsage | null {
  if (!metadata) return null;
  return {
    inputTokens: metadata.promptTokenCount ?? 0,
    // Thinking tokens are billed as output tokens.
    outputTokens: (metadata.candidatesTokenCount ?? 0) + (metadata.thoughtsTokenCount ?? 0),
  };
}
