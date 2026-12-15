import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import { ConnectionCheckService } from './connection-check.service.js';

function createService(options: {
  mongoPing: () => Promise<unknown>;
  redisPing: () => Promise<string>;
}) {
  const mongo = {
    db: { databaseName: 'test', admin: () => ({ ping: vi.fn(options.mongoPing) }) },
  } as unknown as Connection;
  const redis = { ping: vi.fn(options.redisPing) } as unknown as Redis;
  return new ConnectionCheckService(mongo, redis);
}

describe('ConnectionCheckService', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs both connections when MongoDB and Redis respond', async () => {
    const service = createService({
      mongoPing: () => Promise.resolve({ ok: 1 }),
      redisPing: () => Promise.resolve('PONG'),
    });

    await service.onApplicationBootstrap();

    expect(logSpy).toHaveBeenCalledWith('Connected to MongoDB (database "test")');
    expect(logSpy).toHaveBeenCalledWith('Connected to Redis');
  });

  it('fails startup when MongoDB is unreachable', async () => {
    const service = createService({
      mongoPing: () => Promise.reject(new Error('connection refused')),
      redisPing: () => Promise.resolve('PONG'),
    });

    await expect(service.onApplicationBootstrap()).rejects.toThrow('connection refused');
  });

  it('fails startup when Redis is unreachable', async () => {
    const service = createService({
      mongoPing: () => Promise.resolve({ ok: 1 }),
      redisPing: () => Promise.reject(new Error('ECONNREFUSED')),
    });

    await expect(service.onApplicationBootstrap()).rejects.toThrow('ECONNREFUSED');
  });
});
