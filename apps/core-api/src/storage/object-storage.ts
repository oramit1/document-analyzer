export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface PresignedUploadRequest {
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds: number;
}

export interface StoredObjectInfo {
  sizeBytes: number;
  contentType: string | null;
}

export interface ObjectStorage {
  createUploadUrl(request: PresignedUploadRequest): Promise<string>;
  /** Returns null when the object does not exist. */
  getObjectInfo(key: string): Promise<StoredObjectInfo | null>;
  /** Succeeds when the object does not exist. */
  deleteObject(key: string): Promise<void>;
}
