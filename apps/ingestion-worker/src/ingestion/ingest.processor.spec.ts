import type { IngestJobPayload } from '@app/shared';
import { UnrecoverableError, type Job } from 'bullmq';
import { GENERIC_FAILURE_MESSAGE, PermanentIngestError } from './ingestion.errors.js';
import { IngestProcessor } from './ingest.processor.js';
import type { IngestionService } from './ingestion.service.js';

function setup() {
  const ingestion = {
    ingest: vi.fn(() => Promise.resolve()),
    markFailed: vi.fn(() => Promise.resolve()),
  };
  return { processor: new IngestProcessor(ingestion as unknown as IngestionService), ingestion };
}

function job(attemptsMade: number, attempts = 3): Job<IngestJobPayload> {
  return {
    id: 'f1',
    data: { fileId: 'f1' },
    attemptsMade,
    opts: { attempts },
  } as Job<IngestJobPayload>;
}

describe('IngestProcessor', () => {
  it('runs the ingestion for the job file', async () => {
    const { processor, ingestion } = setup();

    await processor.process(job(0));

    expect(ingestion.ingest).toHaveBeenCalledWith('f1');
  });

  it('turns a permanent failure into an UnrecoverableError so BullMQ stops retrying', async () => {
    const { processor, ingestion } = setup();
    ingestion.ingest.mockRejectedValue(new PermanentIngestError('No text'));

    await expect(processor.process(job(0))).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('rethrows other errors unchanged so BullMQ retries', async () => {
    const { processor, ingestion } = setup();
    const rateLimited = new Error('429');
    ingestion.ingest.mockRejectedValue(rateLimited);

    await expect(processor.process(job(0))).rejects.toBe(rateLimited);
  });

  it('does not mark the file failed while attempts remain', async () => {
    const { processor, ingestion } = setup();

    await processor.onFailed(job(1), new Error('429'));

    expect(ingestion.markFailed).not.toHaveBeenCalled();
  });

  it('marks the file failed with a generic message after the last attempt', async () => {
    const { processor, ingestion } = setup();

    await processor.onFailed(job(3), new Error('socket hang up'));

    expect(ingestion.markFailed).toHaveBeenCalledWith('f1', GENERIC_FAILURE_MESSAGE);
  });

  it('marks the file failed with the reason right away for unrecoverable errors', async () => {
    const { processor, ingestion } = setup();

    await processor.onFailed(job(1), new UnrecoverableError('No text was found'));

    expect(ingestion.markFailed).toHaveBeenCalledWith('f1', 'No text was found');
  });
});
