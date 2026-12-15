import { FileStatus } from '@app/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';

@Schema({ collection: 'files', timestamps: true })
export class File {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Chat', required: true })
  chatId: Types.ObjectId;

  @Prop({ type: String, required: true })
  s3Key: string;

  @Prop({ type: String, required: true })
  originalName: string;

  @Prop({ type: Number, required: true })
  sizeBytes: number;

  @Prop({ type: Number, default: null })
  pageCount: number | null;

  @Prop({ type: String, enum: Object.values(FileStatus), required: true })
  status: FileStatus;

  @Prop({ type: String, default: null })
  error: string | null;

  @Prop({ type: String, default: null })
  embeddingModel: string | null;

  createdAt: Date;
  updatedAt: Date;
}

export type FileDocument = HydratedDocument<File>;
export const FileSchema = SchemaFactory.createForClass(File);
