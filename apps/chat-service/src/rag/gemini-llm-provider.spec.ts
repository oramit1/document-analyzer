import type { ConfigService } from '@nestjs/config';
import { GeminiLlmProvider } from './gemini-llm-provider.js';
import type { LlmStreamPart } from './llm-provider.js';

const generateContentStream = vi.fn();

vi.mock('@google/genai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@google/genai')>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = { generateContentStream };
    },
  };
});

async function* chunks(...items: unknown[]): AsyncGenerator<unknown> {
  for (const item of items) {
    await Promise.resolve();
    yield item;
  }
}

describe('GeminiLlmProvider', () => {
  const settings: Record<string, unknown> = { GEMINI_API_KEY: 'test-key', LLM_MODEL: 'test-model' };
  const config = { getOrThrow: (key: string) => settings[key] } as unknown as ConfigService;

  it('streams text with the system instruction and reports token usage', async () => {
    generateContentStream.mockResolvedValue(
      chunks(
        { text: 'Two ' },
        {
          text: 'years [1].',
          usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 5, thoughtsTokenCount: 7 },
        },
      ),
    );
    const provider = new GeminiLlmProvider(config);

    const parts: LlmStreamPart[] = [];
    for await (const part of provider.stream({ system: 'rules', user: 'sources + question' })) {
      parts.push(part);
    }

    expect(generateContentStream).toHaveBeenCalledWith({
      model: 'test-model',
      contents: 'sources + question',
      config: { systemInstruction: 'rules' },
    });
    expect(parts).toEqual([
      { text: 'Two ', usage: null },
      { text: 'years [1].', usage: { inputTokens: 100, outputTokens: 12 } },
    ]);
  });
});
