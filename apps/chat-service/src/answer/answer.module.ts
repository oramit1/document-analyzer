import { Chat, ChatSchema, File, FileSchema, Message, MessageSchema } from '@app/db';
import { ANSWER_QUEUE } from '@app/shared';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { RagModule } from '../rag/rag.module.js';
import { AnswerProcessor } from './answer.processor.js';
import { AskController } from './ask.controller.js';
import { AskService } from './ask.service.js';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.getOrThrow<string>('REDIS_URL') },
      }),
    }),
    BullModule.registerQueue({ name: ANSWER_QUEUE }),
    MongooseModule.forFeature([
      { name: Chat.name, schema: ChatSchema },
      { name: File.name, schema: FileSchema },
      { name: Message.name, schema: MessageSchema },
    ]),
    RagModule,
  ],
  controllers: [AskController],
  providers: [AskService, AnswerProcessor],
})
export class AnswerModule {}
