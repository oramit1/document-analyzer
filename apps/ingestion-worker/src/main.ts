import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

// No HTTP server: the worker only consumes queue jobs.
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
}
await bootstrap();
