import { Logger } from '@nestjs/common';
import type { IngestJobPayload } from '@app/shared';
import type { Job } from 'bullmq';
import { IngestProcessor } from './ingest.processor.js';

describe('IngestProcessor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs the received job with its fileId', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const job = { id: 'f1', data: { fileId: 'f1' }, attemptsMade: 0 } as Job<IngestJobPayload>;

    await new IngestProcessor().process(job);

    expect(logSpy).toHaveBeenCalledWith('Received ingest job jobId=f1 fileId=f1 attempt=1');
  });
});
