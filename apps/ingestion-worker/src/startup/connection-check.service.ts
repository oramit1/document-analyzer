import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { INGEST_QUEUE } from '@app/shared';
import { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import { REDIS_CLIENT } from '../redis/redis.constants.js';

// Fails startup if a dependency is unreachable, so a broken worker never sits idle looking healthy.
@Injectable()
export class ConnectionCheckService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ConnectionCheckService.name);

  constructor(
    @InjectConnection() private readonly mongo: Connection,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.checkMongo();
    await this.checkRedis();
    this.logger.log(`Ready to consume the "${INGEST_QUEUE}" queue`);
  }

  private async checkMongo(): Promise<void> {
    if (!this.mongo.db) {
      throw new Error('MongoDB connection has no database handle');
    }
    await this.mongo.db.admin().ping();
    this.logger.log(`Connected to MongoDB (database "${this.mongo.db.databaseName}")`);
  }

  private async checkRedis(): Promise<void> {
    await this.redis.ping();
    this.logger.log('Connected to Redis');
  }
}
