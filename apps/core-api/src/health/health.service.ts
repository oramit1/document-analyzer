import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { DependencyStatus, type HealthResponse } from '@app/shared';
import { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import { REDIS_CLIENT } from '../redis/redis.constants.js';
import { HEALTH_CHECK_TIMEOUT_MS, REDIS_PONG } from './health.constants.js';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @InjectConnection() private readonly mongo: Connection,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async check(): Promise<HealthResponse> {
    const [mongo, redis] = await Promise.all([
      this.probe('mongo', () => this.pingMongo()),
      this.probe('redis', () => this.pingRedis()),
    ]);
    const allUp = mongo === DependencyStatus.Up && redis === DependencyStatus.Up;
    return { status: allUp ? DependencyStatus.Up : DependencyStatus.Down, mongo, redis };
  }

  private async pingMongo(): Promise<boolean> {
    if (!this.mongo.db) return false;
    const result = await this.mongo.db.admin().ping();
    return result['ok'] === 1;
  }

  private async pingRedis(): Promise<boolean> {
    return (await this.redis.ping()) === REDIS_PONG;
  }

  private async probe(name: string, ping: () => Promise<boolean>): Promise<DependencyStatus> {
    try {
      const ok = await withTimeout(ping(), HEALTH_CHECK_TIMEOUT_MS);
      return ok ? DependencyStatus.Up : DependencyStatus.Down;
    } catch (error) {
      this.logger.warn(`${name} health check failed: ${errorMessage(error)}`);
      return DependencyStatus.Down;
    }
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
