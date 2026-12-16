import { MessageRole, MessageStatus } from '@app/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';

@Schema({ _id: false })
export class CitationEntry {
  /** The `[n]` marker in the answer text. */
  @Prop({ type: Number, required: true })
  ref: number;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Chunk', required: true })
  chunkId: Types.ObjectId;

  @Prop({ type: Number, required: true })
  page: number;

  @Prop({ type: Number, required: true })
  startLine: number;

  @Prop({ type: Number, required: true })
  endLine: number;

  @Prop({ type: String, required: true })
  snippet: string;
}

@Schema({ _id: false })
export class TokenUsage {
  @Prop({ type: Number, required: true })
  inputTokens: number;

  @Prop({ type: Number, required: true })
  outputTokens: number;
}

const CitationEntrySchema = SchemaFactory.createForClass(CitationEntry);
const TokenUsageSchema = SchemaFactory.createForClass(TokenUsage);

@Schema({ collection: 'messages', timestamps: true })
export class Message {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Chat', required: true })
  chatId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(MessageRole), required: true })
  role: MessageRole;

  @Prop({ type: String, required: true })
  content: string;

  @Prop({ type: String, enum: Object.values(MessageStatus), required: true })
  status: MessageStatus;

  // Bounded: one entry per retrieved chunk (top-k).
  @Prop({ type: [CitationEntrySchema], default: [] })
  citations: CitationEntry[];

  @Prop({ type: TokenUsageSchema, default: null })
  usage: TokenUsage | null;

  createdAt: Date;
  updatedAt: Date;
}

export type MessageDocument = HydratedDocument<Message>;
export const MessageSchema = SchemaFactory.createForClass(Message);
MessageSchema.index({ chatId: 1, createdAt: 1 });
