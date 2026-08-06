import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AccountRecord, EncryptedVaultEnvelope } from '$lib/shared/types';
import { closeMongoConnections, MongoStorage } from './mongodb';

const integrationEnabled = process.env.MONGODB_INTEGRATION === '1' && Boolean(process.env.MONGODB_URI);
const integration = describe.skipIf(!integrationEnabled);

integration('MongoStorage integration', () => {
  const uri = process.env.MONGODB_URI as string;
  const checkpointUri = process.env.MONGODB_CHECKPOINT_URI || uri;
  const suffix = randomUUID().replaceAll('-', '');
  const databaseName = `zta_integration_${suffix}`;
  const checkpointDatabaseName = `zta_integration_integrity_${suffix}`;
  const encryptionKey = process.env.DATA_ENCRYPTION_KEY ?? 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
  let storage: MongoStorage;

  beforeAll(async () => {
    storage = new MongoStorage(uri, databaseName, encryptionKey, checkpointUri, checkpointDatabaseName);
    await storage.getAccountById('integration-bootstrap');
  });

  afterAll(async () => {
    await closeMongoConnections();
    const clients = [new MongoClient(uri)];
    if (checkpointUri !== uri) clients.push(new MongoClient(checkpointUri));
    try {
      await Promise.all(clients.map((client) => client.connect()));
      await clients[0].db(databaseName).dropDatabase();
      if (clients[1]) await clients[1].db(checkpointDatabaseName).dropDatabase();
    } finally {
      await Promise.all(clients.map((client) => client.close()));
    }
  });

  it('persists encrypted accounts and enforces lookup uniqueness', async () => {
    const account: AccountRecord = {
      userId: `user-${suffix}`,
      email: `user-${suffix}@example.test`,
      displayName: 'Integration User',
      passwordHash: null,
      authProvider: 'key',
      providerSubject: null,
      publicKey: `public-key-${suffix}`,
      pqPublicKey: `pq-public-key-${suffix}`,
      createdAt: new Date().toISOString()
    };

    await expect(storage.createAccount(account)).resolves.toEqual(account);
    await expect(storage.getAccountByPublicKey(account.publicKey!)).resolves.toEqual(account);
    await expect(storage.getAccountByEmail(account.email!)).resolves.toEqual(account);
    await expect(storage.createAccount(account)).resolves.toBeNull();
  });

  it('creates, reads, and revokes server-side sessions', async () => {
    const sessionId = `session-${suffix}`;
    const userId = `session-user-${suffix}`;
    const expiresAt = new Date(Date.now() + 60_000);

    await expect(storage.createSession(sessionId, userId, expiresAt)).resolves.toBe(true);
    await expect(storage.getSession(sessionId)).resolves.toMatchObject({ userId });
    await expect(storage.revokeSession(sessionId)).resolves.toBe(true);
    await expect(storage.getSession(sessionId)).resolves.toBeNull();
    await expect(storage.revokeSession(sessionId)).resolves.toBe(false);
  });

  it('atomically consumes each authentication challenge once', async () => {
    const challenge = `challenge-${suffix}`;

    await expect(storage.storeChallenge(challenge, new Date(Date.now() + 60_000))).resolves.toBe(true);
    await expect(storage.consumeChallenge(challenge)).resolves.toBe(true);
    await expect(storage.consumeChallenge(challenge)).resolves.toBe(false);
  });

  it('persists vault revisions and rejects stale writes', async () => {
    const userId = `vault-user-${suffix}`;
    const envelope: EncryptedVaultEnvelope = {
      formatVersion: 1,
      algorithm: 'AES-256-GCM',
      nonce: 'integration-nonce',
      ciphertext: 'integration-ciphertext'
    };

    const record = await storage.putVault(userId, 0, envelope, 'hash-1');
    expect(record).toMatchObject({ userId, revision: 1, contentHash: 'hash-1', envelope });
    await expect(storage.getVault(userId)).resolves.toMatchObject({ userId, revision: 1, contentHash: 'hash-1' });
    await expect(storage.putVault(userId, 0, envelope, 'stale-hash')).resolves.toBeNull();
  });
});
