import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const port = app.get(ConfigService).getOrThrow<number>('CORE_API_PORT');
  await app.listen(port);
  Logger.log(`core-api listening on port ${port}`, 'Bootstrap');
}
await bootstrap();
