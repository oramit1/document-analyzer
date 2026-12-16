import type { ConfigService } from '@nestjs/config';
import { GeminiLlmProvider } from './gemini-llm-provider.js';
import type { LlmStreamPart } from './llm-provider.js';

const generateContentStream = vi.fn();
const generateContent = vi.fn();

vi.mock('@google/genai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@google/genai')>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = { generateContentStream, generateContent };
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

  it('generates a short answer in one call with token usage', async () => {
    generateContent.mockResolvedValue({
      text: 'Standalone question?',
      usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 6 },
    });
    const provider = new GeminiLlmProvider(config);

    const result = await provider.generate({ system: 'rewrite rules', user: 'conversation' });

    expect(generateContent).toHaveBeenCalledWith({
      model: 'test-model',
      contents: 'conversation',
      config: { systemInstruction: 'rewrite rules' },
    });
    expect(result).toEqual({
      text: 'Standalone question?',
      usage: { inputTokens: 40, outputTokens: 6 },
    });
  });
});
