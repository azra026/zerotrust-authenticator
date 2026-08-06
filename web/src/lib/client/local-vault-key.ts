const databaseName = 'zerotrust-authenticator';
const storeName = 'oauth-vault-keys';

type StoredVaultKey = {
  userId: string;
  key: CryptoKey;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: 'userId' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open local vault storage'));
  });
}

function readKey(database: IDBDatabase, userId: string): Promise<CryptoKey | null> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(userId) as IDBRequest<StoredVaultKey | undefined>;
    request.onsuccess = () => resolve(request.result?.key ?? null);
    request.onerror = () => reject(request.error ?? new Error('Unable to read the local vault key'));
  });
}

function writeKey(database: IDBDatabase, record: StoredVaultKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).put(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to save the local vault key'));
  });
}

export async function getLocalVaultKey(userId: string): Promise<CryptoKey | null> {
  const database = await openDatabase();
  try {
    return await readKey(database, userId);
  } finally {
    database.close();
  }
}

export async function createLocalVaultKey(userId: string): Promise<CryptoKey> {
  const database = await openDatabase();
  try {
    const existing = await readKey(database, userId);
    if (existing) return existing;

    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await writeKey(database, { userId, key });
    return key;
  } finally {
    database.close();
  }
}
