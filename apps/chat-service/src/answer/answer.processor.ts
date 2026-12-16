import { ANSWER_QUEUE, type AnswerJobPayload } from '@app/shared';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { UnrecoverableError, type Job } from 'bullmq';
import { AnswerFailedError } from '../rag/rag.errors.js';
import { RagService } from '../rag/rag.service.js';

@Processor(ANSWER_QUEUE)
export class AnswerProcessor extends WorkerHost {
  private readonly logger = new Logger(AnswerProcessor.name);

  constructor(private readonly rag: RagService) {
    super();
  }

  async process(job: Job<AnswerJobPayload>): Promise<void> {
    const { chatId, messageId } = job.data;
    this.logger.log(
      `Processing ${ANSWER_QUEUE} job jobId=${job.id ?? 'unknown'} chatId=${chatId} messageId=${messageId} attempt=${job.attemptsMade + 1}`,
    );
    try {
      await this.rag.answer(chatId, messageId);
    } catch (error) {
      // The question is already `failed` and its tokens may be streamed: a retry would repeat them.
      if (error instanceof AnswerFailedError) throw new UnrecoverableError(error.message);
      throw error;
    }
  }
}
