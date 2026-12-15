import type { AnswerJobPayload } from '@app/shared';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { AnswerProcessor } from './answer.processor.js';

describe('AnswerProcessor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs the message it received', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const job = { id: 'm1', data: { chatId: 'c1', messageId: 'm1' } } as Job<AnswerJobPayload>;

    await new AnswerProcessor().process(job);

    expect(logSpy).toHaveBeenCalledWith('Received answer job jobId=m1 chatId=c1 messageId=m1');
  });
});
