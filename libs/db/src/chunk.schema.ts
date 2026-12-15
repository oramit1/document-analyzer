import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';

@Schema({ collection: 'chunks', timestamps: true })
export class Chunk {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'File', required: true })
  fileId: Types.ObjectId;

  @Prop({ type: Number, required: true })
  chunkIndex: number;

  @Prop({ type: String, required: true })
  text: string;

  @Prop({ type: Number, required: true })
  page: number;

  @Prop({ type: Number, required: true })
  startLine: number;

  @Prop({ type: Number, required: true })
  endLine: number;

  @Prop({ type: [Number], required: true })
  embedding: number[];

  @Prop({ type: String, required: true })
  embeddingModel: string;

  createdAt: Date;
  updatedAt: Date;
}

export type ChunkDocument = HydratedDocument<Chunk>;
export const ChunkSchema = SchemaFactory.createForClass(Chunk);
// Unique: a re-run job can never leave two copies of the same chunk.
ChunkSchema.index({ fileId: 1, chunkIndex: 1 }, { unique: true });
