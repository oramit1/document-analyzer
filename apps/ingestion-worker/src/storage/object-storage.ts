export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface ObjectStorage {
  getObject(key: string): Promise<Uint8Array>;
}
