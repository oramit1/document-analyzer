import { INGEST_QUEUE, type IngestJobPayload } from '@app/shared';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

// Feature 02 only proves delivery: the ingestion pipeline arrives in feature 03.
@Processor(INGEST_QUEUE)
export class IngestProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestProcessor.name);

  process(job: Job<IngestJobPayload>): Promise<void> {
    this.logger.log(
      `Received ${INGEST_QUEUE} job jobId=${job.id ?? 'unknown'} fileId=${job.data.fileId} attempt=${job.attemptsMade + 1}`,
    );
    return Promise.resolve();
  }
}
