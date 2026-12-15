import { INGEST_QUEUE, type IngestJobPayload } from '@app/shared';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { UnrecoverableError, type Job } from 'bullmq';
import { GENERIC_FAILURE_MESSAGE, PermanentIngestError } from './ingestion.errors.js';
import { IngestionService } from './ingestion.service.js';

@Processor(INGEST_QUEUE)
export class IngestProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestProcessor.name);

  constructor(private readonly ingestion: IngestionService) {
    super();
  }

  async process(job: Job<IngestJobPayload>): Promise<void> {
    this.logger.log(
      `Processing ${INGEST_QUEUE} job jobId=${job.id ?? 'unknown'} fileId=${job.data.fileId} attempt=${job.attemptsMade + 1}`,
    );
    try {
      await this.ingestion.ingest(job.data.fileId);
    } catch (error) {
      // BullMQ skips the remaining attempts for an UnrecoverableError.
      if (error instanceof PermanentIngestError) throw new UnrecoverableError(error.message);
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<IngestJobPayload> | undefined, error: Error): Promise<void> {
    if (!job) return;
    const attempts = job.opts.attempts ?? 1;
    const final = error instanceof UnrecoverableError || job.attemptsMade >= attempts;
    this.logger.warn(
      `${INGEST_QUEUE} job failed jobId=${job.id ?? 'unknown'} fileId=${job.data.fileId} attempt=${job.attemptsMade}/${attempts} final=${final}: ${error.message}`,
    );
    if (!final) return;
    const reason = error instanceof UnrecoverableError ? error.message : GENERIC_FAILURE_MESSAGE;
    try {
      await this.ingestion.markFailed(job.data.fileId, reason);
    } catch (markError) {
      this.logger.error(
        `Could not mark fileId=${job.data.fileId} failed`,
        markError instanceof Error ? markError.stack : String(markError),
      );
    }
  }
}
