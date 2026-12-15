import { ANSWER_QUEUE, type AnswerJobPayload } from '@app/shared';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

// Feature 04 only proves the hand-off: answering (RAG) arrives in feature 05.
@Processor(ANSWER_QUEUE)
export class AnswerProcessor extends WorkerHost {
  private readonly logger = new Logger(AnswerProcessor.name);

  process(job: Job<AnswerJobPayload>): Promise<void> {
    this.logger.log(
      `Received ${ANSWER_QUEUE} job jobId=${job.id ?? 'unknown'} chatId=${job.data.chatId} messageId=${job.data.messageId}`,
    );
    return Promise.resolve();
  }
}
