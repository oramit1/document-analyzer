import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';

@Schema({ collection: 'chats', timestamps: true })
export class Chat {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: String, required: true })
  title: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'File', default: null })
  fileId: Types.ObjectId | null;

  createdAt: Date;
  updatedAt: Date;
}

export type ChatDocument = HydratedDocument<Chat>;
export const ChatSchema = SchemaFactory.createForClass(Chat);
ChatSchema.index({ userId: 1, updatedAt: -1 });
