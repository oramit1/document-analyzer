import { DependencyStatus } from '@app/shared';
import { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import { HealthService } from './health.service.js';

function createService(options: {
  mongoPing: () => Promise<unknown>;
  redisPing: () => Promise<string>;
}) {
  const mongo = {
    db: { admin: () => ({ ping: vi.fn(options.mongoPing) }) },
  } as unknown as Connection;
  const redis = { ping: vi.fn(options.redisPing) } as unknown as Redis;
  return new HealthService(mongo, redis);
}

describe('HealthService', () => {
  it('reports up when MongoDB and Redis respond', async () => {
    const service = createService({
      mongoPing: () => Promise.resolve({ ok: 1 }),
      redisPing: () => Promise.resolve('PONG'),
    });

    await expect(service.check()).resolves.toEqual({
      status: DependencyStatus.Up,
      mongo: DependencyStatus.Up,
      redis: DependencyStatus.Up,
    });
  });

  it('reports mongo down when the ping fails', async () => {
    const service = createService({
      mongoPing: () => Promise.reject(new Error('connection refused')),
      redisPing: () => Promise.resolve('PONG'),
    });

    await expect(service.check()).resolves.toEqual({
      status: DependencyStatus.Down,
      mongo: DependencyStatus.Down,
      redis: DependencyStatus.Up,
    });
  });

  it('reports redis down when the ping does not answer in time', async () => {
    vi.useFakeTimers();
    const service = createService({
      mongoPing: () => Promise.resolve({ ok: 1 }),
      redisPing: () => new Promise<string>(() => undefined),
    });

    const result = service.check();
    await vi.advanceTimersByTimeAsync(5000);

    await expect(result).resolves.toEqual({
      status: DependencyStatus.Down,
      mongo: DependencyStatus.Up,
      redis: DependencyStatus.Down,
    });
    vi.useRealTimers();
  });

  it('reports mongo down when there is no database handle', async () => {
    const mongo = { db: undefined } as unknown as Connection;
    const redis = { ping: vi.fn(() => Promise.resolve('PONG')) } as unknown as Redis;

    const result = await new HealthService(mongo, redis).check();

    expect(result.mongo).toBe(DependencyStatus.Down);
  });
});
