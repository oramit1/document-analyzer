import { Chat, ChatSchema, File, FileSchema } from '@app/db';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { Redis } from 'ioredis';
import { ChatEventsController } from './chat-events.controller.js';
import { ChatEventsService } from './chat-events.service.js';
import { ChatSubscriptionsService } from './chat-subscriptions.service.js';
import { REDIS_SUBSCRIBER } from './events.constants.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Chat.name, schema: ChatSchema },
      { name: File.name, schema: FileSchema },
    ]),
  ],
  controllers: [ChatEventsController],
  providers: [
    {
      provide: REDIS_SUBSCRIBER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis =>
        new Redis(config.getOrThrow<string>('REDIS_URL')),
    },
    ChatSubscriptionsService,
    ChatEventsService,
  ],
})
export class EventsModule {}
