import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { validateEnv } from './config/env.validation.js';
import { ENV_FILE_PATH, MONGO_SERVER_SELECTION_TIMEOUT_MS } from './config/config.constants.js';
import { IngestionModule } from './ingestion/ingestion.module.js';
import { RedisModule } from './redis/redis.module.js';
import { ConnectionCheckService } from './startup/connection-check.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ENV_FILE_PATH, validate: validateEnv }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGO_URI'),
        serverSelectionTimeoutMS: MONGO_SERVER_SELECTION_TIMEOUT_MS,
      }),
    }),
    RedisModule,
    IngestionModule,
  ],
  providers: [ConnectionCheckService],
})
export class AppModule {}
