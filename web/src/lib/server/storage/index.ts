import { getConfig } from '$lib/server/config';
import { MongoStorage } from './mongodb';
import type { StorageAdapter } from './types';

let adapter: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (adapter) return adapter;
  const config = getConfig();
  adapter = new MongoStorage(
    config.mongodbUri,
    config.mongodbDb,
    config.dataEncryptionKey,
    config.checkpointMongoUri,
    config.checkpointMongoDb
  );
  return adapter;
}

export type { StorageAdapter } from './types';
