import { Chat, File, Message, type MessageDocument } from '@app/db';
import { EMBEDDING_PROVIDER, type EmbeddingProvider } from '@app/providers';
import {
  ErrorCode,
  FileStatus,
  MessageRole,
  MessageStatus,
  SseEventType,
  type Citation,
} from '@app/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ChatEventsPublisher } from '../events/chat-events.publisher.js';
import { mapCitations } from './citation-mapper.js';
import { LLM_PROVIDER, type LlmProvider, type LlmUsage } from './llm-provider.js';
import { buildPrompt } from './prompt-builder.js';
import { ANSWER_FAILED_MESSAGE, I_DONT_KNOW_ANSWER } from './rag.constants.js';
import { AnswerFailedError } from './rag.errors.js';
import { hasRelevantSource } from './relevance.js';
import { VECTOR_STORE, type ScoredChunk, type VectorStore } from './vector-store.js';

interface Answer {
  content: string;
  citations: Citation[];
  usage: LlmUsage | null;
}

/** Flow B: answers one pending question from the chat's file, streaming over Pub/Sub. */
@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private readonly topK: number;
  private readonly minScore: number;

  constructor(
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Chat.name) private readonly chatModel: Model<Chat>,
    @InjectModel(File.name) private readonly fileModel: Model<File>,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    @Inject(VECTOR_STORE) private readonly vectorStore: VectorStore,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly events: ChatEventsPublisher,
    config: ConfigService,
  ) {
    this.topK = config.getOrThrow<number>('RETRIEVAL_TOP_K');
    this.minScore = config.getOrThrow<number>('MIN_RELEVANCE_SCORE');
  }

  /** Errors before the question is taken propagate (retryable); after it, `AnswerFailedError`. */
  async answer(chatId: string, messageId: string): Promise<void> {
    const question = await this.take(chatId, messageId);
    if (!question) {
      this.logger.log(`Skipped: question not pending chatId=${chatId} messageId=${messageId}`);
      return;
    }
    try {
      await this.answerTaken(chatId, question);
    } catch (error) {
      await this.fail(chatId, messageId, error);
      throw new AnswerFailedError(messageId, { cause: error });
    }
  }

  /** Atomic `pending → answering`, so only one instance answers a question. */
  private async take(chatId: string, messageId: string): Promise<MessageDocument | null> {
    return this.messageModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(messageId),
          chatId: new Types.ObjectId(chatId),
          role: MessageRole.User,
          status: MessageStatus.Pending,
        },
        { $set: { status: MessageStatus.Answering } },
        { returnDocument: 'after' },
      )
      .exec();
  }

  private async answerTaken(chatId: string, question: MessageDocument): Promise<void> {
    const questionId = question._id.toHexString();
    const fileId = await this.readyFileId(chatId);
    const queryVector = await this.embeddings.embedQuery(question.content);
    const sources = await this.vectorStore.search(fileId, queryVector, this.topK);
    this.logger.log(
      `Retrieved chatId=${chatId} messageId=${questionId} chunks=${sources.length} scores=[${sources
        .map((source) => source.score.toFixed(3))
        .join(', ')}]`,
    );

    const answerId = new Types.ObjectId();
    const answer = hasRelevantSource(sources, this.minScore)
      ? await this.generate(chatId, answerId.toHexString(), question.content, sources)
      : await this.dontKnow(chatId, answerId.toHexString());

    // MongoDB first, then publish: a client that reloads after `done` finds the saved answer.
    await this.messageModel.create({
      _id: answerId,
      userId: question.userId,
      chatId: question.chatId,
      role: MessageRole.Assistant,
      content: answer.content,
      status: MessageStatus.Answered,
      citations: answer.citations.map((citation) => ({
        ...citation,
        chunkId: new Types.ObjectId(citation.chunkId),
      })),
      usage: answer.usage,
    });
    await this.messageModel
      .updateOne(
        { _id: question._id, status: MessageStatus.Answering },
        { $set: { status: MessageStatus.Answered } },
      )
      .exec();
    await this.events.publish(chatId, {
      type: SseEventType.Citations,
      data: { messageId: answerId.toHexString(), citations: answer.citations },
    });
    await this.events.publish(chatId, {
      type: SseEventType.Done,
      data: { messageId: answerId.toHexString() },
    });
    this.logger.log(
      `Answered chatId=${chatId} messageId=${questionId} answerId=${answerId.toHexString()} citations=${answer.citations.length} inputTokens=${answer.usage?.inputTokens ?? 0} outputTokens=${answer.usage?.outputTokens ?? 0}`,
    );
  }

  private async readyFileId(chatId: string): Promise<string> {
    const chat = await this.chatModel.findById(chatId).exec();
    if (!chat?.fileId) throw new Error(`Chat ${chatId} has no file`);
    const file = await this.fileModel.findById(chat.fileId).exec();
    if (file?.status !== FileStatus.Ready) throw new Error(`File of chat ${chatId} is not ready`);
    return file._id.toHexString();
  }

  private async generate(
    chatId: string,
    answerId: string,
    question: string,
    sources: readonly ScoredChunk[],
  ): Promise<Answer> {
    let content = '';
    let usage: LlmUsage | null = null;
    for await (const part of this.llm.stream(buildPrompt(question, sources))) {
      usage = part.usage ?? usage;
      if (!part.text) continue;
      content += part.text;
      await this.events.publish(chatId, {
        type: SseEventType.Token,
        data: { messageId: answerId, text: part.text },
      });
    }
    if (!content.trim()) throw new Error(`Empty answer from ${this.llm.model}`);
    return { content, citations: mapCitations(content, sources), usage };
  }

  private async dontKnow(chatId: string, answerId: string): Promise<Answer> {
    this.logger.log(`No source above MIN_RELEVANCE_SCORE=${this.minScore}: skipping the LLM`);
    await this.events.publish(chatId, {
      type: SseEventType.Token,
      data: { messageId: answerId, text: I_DONT_KNOW_ANSWER },
    });
    return { content: I_DONT_KNOW_ANSWER, citations: [], usage: null };
  }

  private async fail(chatId: string, messageId: string, error: unknown): Promise<void> {
    this.logger.error(
      `Answer failed chatId=${chatId} messageId=${messageId}`,
      error instanceof Error ? error.stack : String(error),
    );
    await this.messageModel
      .updateOne(
        { _id: new Types.ObjectId(messageId), status: MessageStatus.Answering },
        { $set: { status: MessageStatus.Failed } },
      )
      .exec();
    await this.events.publish(chatId, {
      type: SseEventType.Error,
      data: { messageId, code: ErrorCode.AnswerFailed, message: ANSWER_FAILED_MESSAGE },
    });
  }
}
