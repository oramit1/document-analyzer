import type { AnswerJobPayload } from '@app/shared';
import { Logger } from '@nestjs/common';
import { UnrecoverableError, type Job } from 'bullmq';
import { AnswerFailedError } from '../rag/rag.errors.js';
import type { RagService } from '../rag/rag.service.js';
import { AnswerProcessor } from './answer.processor.js';

function setup(answer: () => Promise<void>) {
  const rag = { answer: vi.fn(answer) };
  const processor = new AnswerProcessor(rag as unknown as RagService);
  const job = {
    id: 'm1',
    attemptsMade: 0,
    data: { chatId: 'c1', messageId: 'm1' },
  } as Job<AnswerJobPayload>;
  return { processor, rag, job };
}

describe('AnswerProcessor', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answers the job question', async () => {
    const { processor, rag, job } = setup(() => Promise.resolve());

    await processor.process(job);

    expect(rag.answer).toHaveBeenCalledWith('c1', 'm1');
  });

  it('does not retry once the question was taken and failed', async () => {
    const failed = new AnswerFailedError('m1', { cause: new Error('LLM down') });
    const { processor, job } = setup(() => Promise.reject(failed));

    await expect(processor.process(job)).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('lets errors before the question is taken be retried', async () => {
    const error = new Error('Mongo unavailable');
    const { processor, job } = setup(() => Promise.reject(error));

    await expect(processor.process(job)).rejects.toBe(error);
  });
});
