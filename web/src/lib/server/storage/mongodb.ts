import { MongoClient, type Collection, type Db } from 'mongodb';
import type { AccountRecord, DeviceRecord, EncryptedVaultEnvelope, VaultRecord } from '$lib/shared/types';
import { DataEncryption, type EncryptedValue } from './encryption';
import type { StorageAdapter } from './types';

interface MongoAccountRecord {
  user: EncryptedValue;
  userLookup: string;
  email: EncryptedValue;
  emailLookup: string | null;
  displayName: EncryptedValue;
  passwordHash: EncryptedValue;
  authProvider: EncryptedValue;
  providerLookup: string | null;
  providerSubject: EncryptedValue;
  publicKey: EncryptedValue;
  publicKeyLookup: string | null;
  pqPublicKey: EncryptedValue;
  pqPublicKeyLookup: string | null;
  createdAt: EncryptedValue;
  recordMac: string;
}

interface MongoVaultRecord {
  user: EncryptedValue;
  userLookup: string;
  revision: EncryptedValue;
  revisionLookup: string;
  envelope: EncryptedValue;
  contentHash: EncryptedValue;
  createdAt: EncryptedValue;
  updatedAt: EncryptedValue;
  recordMac: string;
}

interface MongoDeviceRecord {
  user: EncryptedValue;
  userLookup: string;
  device: EncryptedValue;
  deviceLookup: string;
  displayName: EncryptedValue;
  platform: EncryptedValue;
  publicKey: EncryptedValue;
  algorithm: EncryptedValue;
  wrappedVaultKey: EncryptedValue;
  createdAt: EncryptedValue;
  lastSeenAt: EncryptedValue;
  revokedAt: EncryptedValue;
  approved: EncryptedValue;
  stateLookup: string;
  recordMac: string;
}

interface MongoSessionRecord {
  sessionLookup: string;
  user: EncryptedValue;
  userLookup: string;
  expiresAt: Date;
  revokedAt: Date | null;
  recordMac: string;
}

interface MongoChallengeRecord {
  challengeLookup: string;
  expiresAt: Date;
}

interface MongoVaultCheckpointRecord {
  userLookup: string;
  revision: number;
  contentHash: string;
  updatedAt: Date;
  recordMac: string;
}

let clientPromise: Promise<MongoClient> | null = null;
let checkpointClientPromise: Promise<MongoClient> | null = null;

export async function closeMongoConnections(): Promise<void> {
  const promises = [clientPromise, checkpointClientPromise].filter(
    (value): value is Promise<MongoClient> => value !== null
  );
  clientPromise = null;
  checkpointClientPromise = null;
  const clients = await Promise.all(promises);
  await Promise.all([...new Set(clients)].map((client) => client.close()));
}

export class MongoStorage implements StorageAdapter {
  private readonly dbPromise: Promise<Db>;
  private readonly checkpointDbPromise: Promise<Db>;
  private readonly encryption: DataEncryption;
  private readonly readyPromise: Promise<void>;

  constructor(
    uri: string,
    databaseName: string,
    dataEncryptionKey: string,
    checkpointUri = uri,
    checkpointDatabaseName = `${databaseName}_integrity`
  ) {
    this.encryption = new DataEncryption(dataEncryptionKey);
    clientPromise ??= new MongoClient(uri).connect();
    this.dbPromise = clientPromise.then((client) => client.db(databaseName));
    if (checkpointUri === uri) {
      this.checkpointDbPromise = clientPromise.then((client) => client.db(checkpointDatabaseName));
    } else {
      checkpointClientPromise ??= new MongoClient(checkpointUri).connect();
      this.checkpointDbPromise = checkpointClientPromise.then((client) => client.db(checkpointDatabaseName));
    }
    this.readyPromise = Promise.all([
      this.dbPromise.then((db) => this.initialize(db)),
      this.checkpointDbPromise.then((db) => this.initializeCheckpointStore(db))
    ]).then(() => undefined);
  }

  private lookup(value: string): string {
    return this.encryption.lookup(value);
  }

  private revisionLookup(revision: number): string {
    return this.lookup(`revision:${revision}`);
  }

  private providerLookup(provider: AccountRecord['authProvider'], subject: string): string {
    return this.lookup(`provider:${provider}:${subject}`);
  }

  private stateLookup(state: 'active' | 'revoked'): string {
    return this.lookup(`device-state:${state}`);
  }

  private encryptField(collection: string, field: string, value: unknown): EncryptedValue {
    return this.encryption.encrypt(value, `${collection}.${field}`);
  }

  private decryptField<T>(collection: string, field: string, value: EncryptedValue): T {
    return this.encryption.decrypt<T>(value, `${collection}.${field}`);
  }

  private stableStringify(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    if (value instanceof Date) return JSON.stringify(value.toISOString());
    if (value && typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => `${JSON.stringify(key)}:${this.stableStringify(item)}`);
      return `{${entries.join(',')}}`;
    }
    const serialized = JSON.stringify(value);
    if (serialized === undefined) throw new Error('Cannot serialize MongoDB integrity payload');
    return serialized;
  }

  private recordPayload(document: object): string {
    const { _id: _id, recordMac: _recordMac, ...payload } = document as object & {
      _id?: unknown;
      recordMac?: unknown;
    };
    return this.stableStringify(payload);
  }

  private legacyRecordPayload(
    document: object,
    collection: 'accounts' | 'vaults' | 'devices' | 'sessions' | 'vault-checkpoints'
  ): string {
    const fieldOrder = {
      accounts: [
        'user',
        'userLookup',
        'email',
        'emailLookup',
        'displayName',
        'passwordHash',
        'authProvider',
        'providerLookup',
        'providerSubject',
        'publicKey',
        'publicKeyLookup',
        'pqPublicKey',
        'pqPublicKeyLookup',
        'createdAt'
      ],
      vaults: ['user', 'userLookup', 'revision', 'revisionLookup', 'envelope', 'contentHash', 'createdAt', 'updatedAt'],
      devices: [
        'user',
        'userLookup',
        'device',
        'deviceLookup',
        'displayName',
        'platform',
        'publicKey',
        'algorithm',
        'wrappedVaultKey',
        'createdAt',
        'lastSeenAt',
        'revokedAt',
        'approved',
        'stateLookup'
      ],
      sessions: ['sessionLookup', 'user', 'userLookup', 'expiresAt', 'revokedAt'],
      'vault-checkpoints': ['userLookup', 'revision', 'contentHash', 'updatedAt']
    } as const;
    const source = document as Record<string, unknown>;
    const payload: Record<string, unknown> = {};
    for (const field of fieldOrder[collection]) {
      if (Object.prototype.hasOwnProperty.call(source, field)) payload[field] = source[field];
    }
    return JSON.stringify(payload);
  }

  private withRecordMac<T extends object>(document: T, collection: string): T & { recordMac: string } {
    return {
      ...document,
      recordMac: this.encryption.mac(this.recordPayload(document), collection)
    };
  }

  private verifyRecord(document: object, collection: string): void {
    const recordMac = (document as { recordMac?: unknown }).recordMac;
    if (typeof recordMac !== 'string') {
      throw new Error(`MongoDB ${collection} record integrity check failed`);
    }
    if (
      !this.encryption.verifyMac(this.recordPayload(document), collection, recordMac) &&
      !this.encryption.verifyMac(
        this.legacyRecordPayload(
          document,
          collection as 'accounts' | 'vaults' | 'devices' | 'sessions' | 'vault-checkpoints'
        ),
        collection,
        recordMac
      )
    ) {
      throw new Error(`MongoDB ${collection} record integrity check failed`);
    }
  }

  private hasLegacyRecordMac(document: object, collection: 'accounts' | 'vaults' | 'devices' | 'sessions'): boolean {
    const recordMac = (document as { recordMac?: unknown }).recordMac;
    return typeof recordMac === 'string' && this.encryption.verifyMac(
      this.legacyRecordPayload(document, collection),
      collection,
      recordMac
    );
  }

  private hasOnlyLegacyEncryption(document: Record<string, unknown>): boolean {
    const encryptedValues = Object.values(document).filter(
      (value): value is EncryptedValue => Boolean(value && typeof value === 'object' && 'v' in value)
    );
    return encryptedValues.length > 0 && encryptedValues.every((value) => value.v === 1 && value.ctx === undefined);
  }

  private async initialize(db: Db): Promise<void> {
    await this.migrateLegacyData(db);

    await db.collection<MongoAccountRecord>('accounts').createIndex({ userLookup: 1 }, { unique: true });
    await db.collection<MongoAccountRecord>('accounts').createIndex(
      { emailLookup: 1 },
      { unique: true, partialFilterExpression: { emailLookup: { $type: 'string' } } }
    );
    await db.collection<MongoAccountRecord>('accounts').createIndex(
      { publicKeyLookup: 1 },
      { unique: true, partialFilterExpression: { publicKeyLookup: { $type: 'string' } } }
    );
    await db.collection<MongoAccountRecord>('accounts').createIndex(
      { pqPublicKeyLookup: 1 },
      { unique: true, partialFilterExpression: { pqPublicKeyLookup: { $type: 'string' } } }
    );
    await db.collection<MongoAccountRecord>('accounts').createIndex(
      { providerLookup: 1 },
      { unique: true, partialFilterExpression: { providerLookup: { $type: 'string' } } }
    );
    await db.collection<MongoVaultRecord>('vaults').createIndex({ userLookup: 1 }, { unique: true });
    await db.collection<MongoDeviceRecord>('devices').createIndex({ userLookup: 1, deviceLookup: 1 }, { unique: true });
    await db.collection<MongoSessionRecord>('sessions').createIndex({ sessionLookup: 1 }, { unique: true });
    await db.collection<MongoSessionRecord>('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    await db.collection<MongoChallengeRecord>('challenges').createIndex({ challengeLookup: 1 }, { unique: true });
    await db.collection<MongoChallengeRecord>('challenges').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  }

  private async initializeCheckpointStore(db: Db): Promise<void> {
    await db.collection<MongoVaultCheckpointRecord>('vault_checkpoints').createIndex({ userLookup: 1 }, { unique: true });
  }

  private async migrateLegacyData(db: Db): Promise<void> {
    const accounts = db.collection<Record<string, unknown>>('accounts');
    const vaults = db.collection<Record<string, unknown>>('vaults');
    const devices = db.collection<Record<string, unknown>>('devices');

    const legacyAccounts = await accounts.find({ userLookup: { $exists: false }, userId: { $exists: true } }).toArray();
    const legacyVaults = await vaults.find({ userLookup: { $exists: false }, userId: { $exists: true } }).toArray();
    const legacyDevices = await devices.find({ userLookup: { $exists: false }, userId: { $exists: true } }).toArray();

    // These legacy indexes are non-sparse. Remove them before unsetting the
    // plaintext fields, otherwise multiple migrated records become null-key
    // duplicates during the update. Only attempt the destructive operation
    // when legacy records actually exist; normal application startup must not
    // require dropIndex privileges just because old index names are absent.
    if (legacyAccounts.length > 0) {
      await this.dropIndexIfPresent(accounts, 'userId_1');
      await this.dropIndexIfPresent(accounts, 'email_1');
      await this.dropIndexIfPresent(accounts, 'publicKey_1');
    }
    if (legacyVaults.length > 0) {
      await this.dropIndexIfPresent(vaults, 'userId_1');
    }
    if (legacyDevices.length > 0) {
      await this.dropIndexIfPresent(devices, 'userId_1_deviceId_1');
      await this.dropIndexIfPresent(devices, 'userId_1');
    }

    for (const document of legacyAccounts) {
      const account = this.legacyAccount(document);
      await accounts.updateOne(
        { _id: document._id },
        {
          $set: { ...this.accountDocument(account) },
          $unset: { userId: '' }
        }
      );
    }

    for (const document of legacyVaults) {
      const record = this.legacyVault(document);
      await vaults.updateOne(
        { _id: document._id },
        {
          $set: { ...this.vaultDocument(record) },
          $unset: { userId: '' }
        }
      );
    }

    for (const document of legacyDevices) {
      const device = this.legacyDevice(document);
      await devices.updateOne(
        { _id: document._id },
        {
          $set: { ...this.deviceDocument(device) },
          $unset: { deviceId: '', userId: '' }
        }
      );
    }

    // Re-wrap records written by the first Mongo-only release. They used
    // authenticated encryption without field context or a record MAC. Reads
    // remain backward compatible, but existing records are upgraded here so
    // field swaps are rejected after the next startup.
    const encryptedAccounts = await accounts.find({
      userLookup: { $exists: true }
    }).toArray();
    for (const document of encryptedAccounts) {
      if (document.recordMac !== undefined && !this.hasLegacyRecordMac(document, 'accounts')) continue;
      if (document.recordMac === undefined && !this.hasOnlyLegacyEncryption(document)) continue;
      const account = this.decryptAccountDocument(document as unknown as MongoAccountRecord);
      await accounts.updateOne({ _id: document._id }, { $set: { ...this.accountDocument(account) } });
    }

    const encryptedVaults = await vaults.find({
      userLookup: { $exists: true }
    }).toArray();
    for (const document of encryptedVaults) {
      if (document.recordMac !== undefined && !this.hasLegacyRecordMac(document, 'vaults')) continue;
      if (document.recordMac === undefined && !this.hasOnlyLegacyEncryption(document)) continue;
      const vault = this.decryptVaultDocument(document as unknown as MongoVaultRecord);
      await vaults.updateOne({ _id: document._id }, { $set: { ...this.vaultDocument(vault) } });
    }

    const encryptedDevices = await devices.find({
      userLookup: { $exists: true }
    }).toArray();
    for (const document of encryptedDevices) {
      if (document.recordMac !== undefined && !this.hasLegacyRecordMac(document, 'devices')) continue;
      if (document.recordMac === undefined && !this.hasOnlyLegacyEncryption(document)) continue;
      const device = this.decryptDeviceDocument(document as unknown as MongoDeviceRecord);
      await devices.updateOne({ _id: document._id }, { $set: { ...this.deviceDocument(device) } });
    }

  }

  private async dropIndexIfPresent(collection: Collection<Record<string, unknown>>, name: string): Promise<void> {
    try {
      await collection.dropIndex(name);
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code !== 26 && code !== 27) throw error;
    }
  }

  private legacyString(document: Record<string, unknown>, field: string): string {
    const value = document[field];
    if (typeof value !== 'string') throw new Error(`Cannot migrate MongoDB record: ${field} must be a string`);
    return value;
  }

  private legacyNullableString(document: Record<string, unknown>, field: string): string | null {
    const value = document[field];
    if (value === null || typeof value === 'string') return value;
    throw new Error(`Cannot migrate MongoDB record: ${field} must be a string or null`);
  }

  private legacyAccount(document: Record<string, unknown>): AccountRecord {
    const authProvider = this.legacyString(document, 'authProvider');
    if (authProvider !== 'key' && authProvider !== 'oauth') {
      throw new Error('Cannot migrate MongoDB record: invalid account provider');
    }
    return {
      userId: this.legacyString(document, 'userId'),
      email: this.legacyNullableString(document, 'email'),
      displayName: this.legacyNullableString(document, 'displayName'),
      passwordHash: this.legacyNullableString(document, 'passwordHash'),
      authProvider,
      providerSubject: this.legacyNullableString(document, 'providerSubject'),
      publicKey: this.legacyNullableString(document, 'publicKey'),
      pqPublicKey: document.pqPublicKey === undefined ? null : this.legacyNullableString(document, 'pqPublicKey'),
      createdAt: this.legacyString(document, 'createdAt')
    };
  }

  private legacyVault(document: Record<string, unknown>): VaultRecord {
    const envelope = document.envelope;
    if (!envelope || typeof envelope !== 'object') {
      throw new Error('Cannot migrate MongoDB record: invalid vault envelope');
    }
    return {
      userId: this.legacyString(document, 'userId'),
      revision: typeof document.revision === 'number' ? document.revision : 0,
      envelope: envelope as EncryptedVaultEnvelope,
      contentHash: this.legacyString(document, 'contentHash'),
      createdAt: this.legacyString(document, 'createdAt'),
      updatedAt: this.legacyString(document, 'updatedAt')
    };
  }

  private legacyDevice(document: Record<string, unknown>): DeviceRecord {
    return {
      deviceId: this.legacyString(document, 'deviceId'),
      userId: this.legacyString(document, 'userId'),
      displayName: this.legacyString(document, 'displayName'),
      platform: this.legacyString(document, 'platform'),
      publicKey: this.legacyString(document, 'publicKey'),
      algorithm: this.legacyString(document, 'algorithm'),
      wrappedVaultKey: this.legacyNullableString(document, 'wrappedVaultKey'),
      createdAt: this.legacyString(document, 'createdAt'),
      lastSeenAt: this.legacyString(document, 'lastSeenAt'),
      revokedAt: this.legacyNullableString(document, 'revokedAt'),
      approved: document.approved === true
    };
  }

  private async accounts(): Promise<Collection<MongoAccountRecord>> {
    await this.readyPromise;
    return (await this.dbPromise).collection<MongoAccountRecord>('accounts');
  }

  private async vaults(): Promise<Collection<MongoVaultRecord>> {
    await this.readyPromise;
    return (await this.dbPromise).collection<MongoVaultRecord>('vaults');
  }

  private async devices(): Promise<Collection<MongoDeviceRecord>> {
    await this.readyPromise;
    return (await this.dbPromise).collection<MongoDeviceRecord>('devices');
  }

  private async sessions(): Promise<Collection<MongoSessionRecord>> {
    await this.readyPromise;
    return (await this.dbPromise).collection<MongoSessionRecord>('sessions');
  }

  private async challenges(): Promise<Collection<MongoChallengeRecord>> {
    await this.readyPromise;
    return (await this.dbPromise).collection<MongoChallengeRecord>('challenges');
  }

  private async vaultCheckpoints(): Promise<Collection<MongoVaultCheckpointRecord>> {
    await this.readyPromise;
    return (await this.checkpointDbPromise).collection<MongoVaultCheckpointRecord>('vault_checkpoints');
  }

  private accountDocument(account: AccountRecord): MongoAccountRecord {
    const document: Omit<MongoAccountRecord, 'recordMac'> = {
      user: this.encryptField('accounts', 'user', account.userId),
      userLookup: this.lookup(account.userId),
      email: this.encryptField('accounts', 'email', account.email),
      emailLookup: account.email ? this.lookup(account.email) : null,
      displayName: this.encryptField('accounts', 'displayName', account.displayName),
      passwordHash: this.encryptField('accounts', 'passwordHash', account.passwordHash),
      authProvider: this.encryptField('accounts', 'authProvider', account.authProvider),
      providerLookup: account.providerSubject ? this.providerLookup(account.authProvider, account.providerSubject) : null,
      providerSubject: this.encryptField('accounts', 'providerSubject', account.providerSubject),
      publicKey: this.encryptField('accounts', 'publicKey', account.publicKey),
      publicKeyLookup: account.publicKey ? this.lookup(account.publicKey) : null,
      pqPublicKey: this.encryptField('accounts', 'pqPublicKey', account.pqPublicKey),
      pqPublicKeyLookup: account.pqPublicKey ? this.lookup(account.pqPublicKey) : null,
      createdAt: this.encryptField('accounts', 'createdAt', account.createdAt)
    };
    return this.withRecordMac(document, 'accounts');
  }

  private accountFromDocument(document: MongoAccountRecord): AccountRecord {
    this.verifyRecord(document, 'accounts');
    return this.decryptAccountDocument(document);
  }

  private assertLookup(value: string, lookup: string, field: string): void {
    if (this.lookup(value) !== lookup) throw new Error(`MongoDB record ${field} lookup mismatch`);
  }

  private assertOptionalLookup(value: string | null, lookup: string | null | undefined, field: string): void {
    if (value === null ? lookup !== null && lookup !== undefined : lookup !== this.lookup(value)) {
      throw new Error(`MongoDB record ${field} lookup mismatch`);
    }
  }

  private decryptAccountDocument(document: MongoAccountRecord): AccountRecord {
    const userId = this.decryptField<string>('accounts', 'user', document.user);
    const email = this.decryptField<string | null>('accounts', 'email', document.email);
    const displayName = this.decryptField<string | null>('accounts', 'displayName', document.displayName);
    const passwordHash = this.decryptField<string | null>('accounts', 'passwordHash', document.passwordHash);
    const authProvider = this.decryptField<AccountRecord['authProvider']>('accounts', 'authProvider', document.authProvider);
    const providerSubject = this.decryptField<string | null>('accounts', 'providerSubject', document.providerSubject);
    const publicKey = this.decryptField<string | null>('accounts', 'publicKey', document.publicKey);
    const pqPublicKey = document.pqPublicKey ? this.decryptField<string | null>('accounts', 'pqPublicKey', document.pqPublicKey) : null;
    const createdAt = this.decryptField<string>('accounts', 'createdAt', document.createdAt);

    this.assertLookup(userId, document.userLookup, 'user');
    this.assertOptionalLookup(email, document.emailLookup, 'email');
    this.assertOptionalLookup(publicKey, document.publicKeyLookup, 'publicKey');
    this.assertOptionalLookup(pqPublicKey, document.pqPublicKeyLookup, 'pqPublicKey');
    if (
      providerSubject === null
        ? document.providerLookup !== null && document.providerLookup !== undefined
        : document.providerLookup !== this.providerLookup(authProvider, providerSubject)
    ) {
      throw new Error('MongoDB record provider lookup mismatch');
    }

    return {
      userId,
      email,
      displayName,
      passwordHash,
      authProvider,
      providerSubject,
      publicKey,
      pqPublicKey,
      createdAt
    };
  }

  private vaultDocument(record: VaultRecord): MongoVaultRecord {
    const document: Omit<MongoVaultRecord, 'recordMac'> = {
      user: this.encryptField('vaults', 'user', record.userId),
      userLookup: this.lookup(record.userId),
      revision: this.encryptField('vaults', 'revision', record.revision),
      revisionLookup: this.revisionLookup(record.revision),
      envelope: this.encryptField('vaults', 'envelope', record.envelope),
      contentHash: this.encryptField('vaults', 'contentHash', record.contentHash),
      createdAt: this.encryptField('vaults', 'createdAt', record.createdAt),
      updatedAt: this.encryptField('vaults', 'updatedAt', record.updatedAt)
    };
    return this.withRecordMac(document, 'vaults');
  }

  private vaultFromDocument(document: MongoVaultRecord): VaultRecord {
    this.verifyRecord(document, 'vaults');
    return this.decryptVaultDocument(document);
  }

  private decryptVaultDocument(document: MongoVaultRecord): VaultRecord {
    const userId = this.decryptField<string>('vaults', 'user', document.user);
    const revision = this.decryptField<number>('vaults', 'revision', document.revision);
    const envelope = this.decryptField<EncryptedVaultEnvelope>('vaults', 'envelope', document.envelope);
    const contentHash = this.decryptField<string>('vaults', 'contentHash', document.contentHash);
    const createdAt = this.decryptField<string>('vaults', 'createdAt', document.createdAt);
    const updatedAt = this.decryptField<string>('vaults', 'updatedAt', document.updatedAt);

    this.assertLookup(userId, document.userLookup, 'user');
    if (!Number.isSafeInteger(revision) || revision < 0 || document.revisionLookup !== this.revisionLookup(revision)) {
      throw new Error('MongoDB vault revision lookup mismatch');
    }

    return {
      userId,
      revision,
      envelope,
      contentHash,
      createdAt,
      updatedAt
    };
  }

  private deviceDocument(device: DeviceRecord): MongoDeviceRecord {
    const document: Omit<MongoDeviceRecord, 'recordMac'> = {
      user: this.encryptField('devices', 'user', device.userId),
      userLookup: this.lookup(device.userId),
      device: this.encryptField('devices', 'device', device.deviceId),
      deviceLookup: this.lookup(device.deviceId),
      displayName: this.encryptField('devices', 'displayName', device.displayName),
      platform: this.encryptField('devices', 'platform', device.platform),
      publicKey: this.encryptField('devices', 'publicKey', device.publicKey),
      algorithm: this.encryptField('devices', 'algorithm', device.algorithm),
      wrappedVaultKey: this.encryptField('devices', 'wrappedVaultKey', device.wrappedVaultKey),
      createdAt: this.encryptField('devices', 'createdAt', device.createdAt),
      lastSeenAt: this.encryptField('devices', 'lastSeenAt', device.lastSeenAt),
      revokedAt: this.encryptField('devices', 'revokedAt', device.revokedAt),
      approved: this.encryptField('devices', 'approved', device.approved),
      stateLookup: this.stateLookup(device.revokedAt ? 'revoked' : 'active')
    };
    return this.withRecordMac(document, 'devices');
  }

  private deviceFromDocument(document: MongoDeviceRecord): DeviceRecord {
    this.verifyRecord(document, 'devices');
    return this.decryptDeviceDocument(document);
  }

  private decryptDeviceDocument(document: MongoDeviceRecord): DeviceRecord {
    const deviceId = this.decryptField<string>('devices', 'device', document.device);
    const userId = this.decryptField<string>('devices', 'user', document.user);
    const displayName = this.decryptField<string>('devices', 'displayName', document.displayName);
    const platform = this.decryptField<string>('devices', 'platform', document.platform);
    const publicKey = this.decryptField<string>('devices', 'publicKey', document.publicKey);
    const algorithm = this.decryptField<string>('devices', 'algorithm', document.algorithm);
    const wrappedVaultKey = this.decryptField<string | null>('devices', 'wrappedVaultKey', document.wrappedVaultKey);
    const createdAt = this.decryptField<string>('devices', 'createdAt', document.createdAt);
    const lastSeenAt = this.decryptField<string>('devices', 'lastSeenAt', document.lastSeenAt);
    const revokedAt = this.decryptField<string | null>('devices', 'revokedAt', document.revokedAt);
    const approved = this.decryptField<boolean>('devices', 'approved', document.approved);

    this.assertLookup(userId, document.userLookup, 'user');
    this.assertLookup(deviceId, document.deviceLookup, 'device');
    if (document.stateLookup !== this.stateLookup(revokedAt ? 'revoked' : 'active')) {
      throw new Error('MongoDB device state lookup mismatch');
    }

    return {
      deviceId,
      userId,
      displayName,
      platform,
      publicKey,
      algorithm,
      wrappedVaultKey,
      createdAt,
      lastSeenAt,
      revokedAt,
      approved
    };
  }

  async getAccountById(userId: string): Promise<AccountRecord | null> {
    const document = await (await this.accounts()).findOne({ userLookup: this.lookup(userId) });
    return document ? this.accountFromDocument(document) : null;
  }

  async getAccountByEmail(email: string): Promise<AccountRecord | null> {
    const document = await (await this.accounts()).findOne({ emailLookup: this.lookup(email) });
    return document ? this.accountFromDocument(document) : null;
  }

  async getAccountByProvider(provider: AccountRecord['authProvider'], subject: string): Promise<AccountRecord | null> {
    const document = await (await this.accounts()).findOne({ providerLookup: this.providerLookup(provider, subject) });
    return document ? this.accountFromDocument(document) : null;
  }

  async getAccountByPublicKey(publicKey: string): Promise<AccountRecord | null> {
    const document = await (await this.accounts()).findOne({ publicKeyLookup: this.lookup(publicKey) });
    return document ? this.accountFromDocument(document) : null;
  }

  async upgradeAccountPqPublicKey(userId: string, pqPublicKey: string): Promise<AccountRecord | null> {
    const collection = await this.accounts();
    const document = await collection.findOne({
      userLookup: this.lookup(userId),
      pqPublicKeyLookup: null
    });
    if (!document) return null;

    const account = this.accountFromDocument(document);
    const upgraded: AccountRecord = { ...account, pqPublicKey };
    try {
      await collection.replaceOne(
        { userLookup: this.lookup(userId), pqPublicKeyLookup: null },
        this.accountDocument(upgraded)
      );
      return upgraded;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return null;
      throw error;
    }
  }

  async createAccount(account: AccountRecord): Promise<AccountRecord | null> {
    try {
      await (await this.accounts()).insertOne(this.accountDocument(account));
      return account;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return null;
      throw error;
    }
  }

  private sessionDocument(
    sessionId: string,
    userId: string,
    expiresAt: Date,
    revokedAt: Date | null = null
  ): MongoSessionRecord {
    return this.withRecordMac(
      {
        sessionLookup: this.lookup(sessionId),
        user: this.encryptField('sessions', 'user', userId),
        userLookup: this.lookup(userId),
        expiresAt,
        revokedAt
      },
      'sessions'
    );
  }

  private sessionFromDocument(document: MongoSessionRecord): { userId: string; expiresAt: Date; revokedAt: Date | null } {
    this.verifyRecord(document, 'sessions');
    const userId = this.decryptField<string>('sessions', 'user', document.user);
    this.assertLookup(userId, document.userLookup, 'session user');
    return { userId, expiresAt: document.expiresAt, revokedAt: document.revokedAt };
  }

  private vaultCheckpointDocument(userId: string, record: VaultRecord): MongoVaultCheckpointRecord {
    return this.withRecordMac(
      {
        userLookup: this.lookup(userId),
        revision: record.revision,
        contentHash: record.contentHash,
        updatedAt: new Date(record.updatedAt)
      },
      'vault-checkpoints'
    );
  }

  private vaultCheckpointFromDocument(document: MongoVaultCheckpointRecord): MongoVaultCheckpointRecord {
    this.verifyRecord(document, 'vault-checkpoints');
    if (!Number.isSafeInteger(document.revision) || document.revision < 0) {
      throw new Error('MongoDB vault checkpoint revision is invalid');
    }
    return document;
  }

  private async assertVaultCheckpoint(userId: string, record: VaultRecord): Promise<void> {
    const collection = await this.vaultCheckpoints();
    const userLookup = this.lookup(userId);
    const document = await collection.findOne({ userLookup });
    if (!document) {
      try {
        await collection.insertOne(this.vaultCheckpointDocument(userId, record));
        return;
      } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
      }
    }

    const current = this.vaultCheckpointFromDocument((await collection.findOne({ userLookup }))!);
    if (record.revision < current.revision || (record.revision === current.revision && record.contentHash !== current.contentHash)) {
      throw new Error('MongoDB vault rollback detected');
    }
    if (record.revision > current.revision) {
      const result = await collection.replaceOne(
        { userLookup, recordMac: current.recordMac },
        this.vaultCheckpointDocument(userId, record)
      );
      if (result.matchedCount !== 1) throw new Error('MongoDB vault checkpoint update conflict');
    }
  }

  async createSession(sessionId: string, userId: string, expiresAt: Date): Promise<boolean> {
    try {
      await (await this.sessions()).insertOne(this.sessionDocument(sessionId, userId, expiresAt));
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  }

  async getSession(sessionId: string): Promise<{ userId: string; expiresAt: Date } | null> {
    const document = await (await this.sessions()).findOne({
      sessionLookup: this.lookup(sessionId),
      revokedAt: null,
      expiresAt: { $gt: new Date() }
    });
    if (!document) return null;
    const session = this.sessionFromDocument(document);
    return session.revokedAt || session.expiresAt <= new Date() ? null : session;
  }

  async revokeSession(sessionId: string): Promise<boolean> {
    const collection = await this.sessions();
    const document = await collection.findOne({ sessionLookup: this.lookup(sessionId), revokedAt: null });
    if (!document) return false;
    const session = this.sessionFromDocument(document);
    const result = await collection.replaceOne(
      { sessionLookup: document.sessionLookup, recordMac: document.recordMac },
      this.sessionDocument(sessionId, session.userId, session.expiresAt, new Date())
    );
    return result.matchedCount === 1;
  }

  async storeChallenge(challenge: string, expiresAt: Date): Promise<boolean> {
    try {
      await (await this.challenges()).insertOne({ challengeLookup: this.lookup(challenge), expiresAt });
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  }

  async consumeChallenge(challenge: string): Promise<boolean> {
    const result = await (await this.challenges()).deleteOne({
      challengeLookup: this.lookup(challenge),
      expiresAt: { $gt: new Date() }
    });
    return result.deletedCount === 1;
  }

  async getVault(userId: string): Promise<VaultRecord | null> {
    const document = await (await this.vaults()).findOne({ userLookup: this.lookup(userId) }, { projection: { _id: 0 } });
    if (!document) return null;
    const record = this.vaultFromDocument(document);
    await this.assertVaultCheckpoint(userId, record);
    return record;
  }

  async putVault(
    userId: string,
    expectedRevision: number,
    envelope: EncryptedVaultEnvelope,
    contentHash: string
  ): Promise<VaultRecord | null> {
    const collection = await this.vaults();
    const userLookup = this.lookup(userId);
    const currentDocument = await collection.findOne({ userLookup }, { projection: { _id: 0 } });
    const current = currentDocument ? this.vaultFromDocument(currentDocument) : null;
    if (current) await this.assertVaultCheckpoint(userId, current);
    if ((current?.revision ?? 0) !== expectedRevision) return null;

    const now = new Date().toISOString();
    const record: VaultRecord = {
      userId,
      revision: expectedRevision + 1,
      envelope,
      contentHash,
      createdAt: current?.createdAt ?? now,
      updatedAt: now
    };
    const document = this.vaultDocument(record);

    if (current) {
      const result = await collection.replaceOne(
        { userLookup, revisionLookup: this.revisionLookup(expectedRevision) },
        document
      );
      if (result.matchedCount !== 1) return null;
      await this.assertVaultCheckpoint(userId, record);
      return record;
    }

    try {
      await collection.insertOne(document);
      await this.assertVaultCheckpoint(userId, record);
      return record;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return null;
      throw error;
    }
  }

  async listDevices(userId: string): Promise<DeviceRecord[]> {
    const documents = await (await this.devices()).find({ userLookup: this.lookup(userId) }).toArray();
    return documents.map((document) => this.deviceFromDocument(document));
  }

  async createDevice(device: DeviceRecord): Promise<DeviceRecord | null> {
    try {
      await (await this.devices()).insertOne(this.deviceDocument(device));
      return device;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return null;
      throw error;
    }
  }

  async approveDevice(userId: string, deviceId: string, wrappedVaultKey: string | null): Promise<DeviceRecord | null> {
    const collection = await this.devices();
    const filter = {
      userLookup: this.lookup(userId),
      deviceLookup: this.lookup(deviceId),
      stateLookup: this.stateLookup('active')
    };
    const document = await collection.findOne(filter, { projection: { _id: 0 } });
    if (!document) return null;
    const device: DeviceRecord = {
      ...this.deviceFromDocument(document),
      approved: true,
      wrappedVaultKey,
      lastSeenAt: new Date().toISOString()
    };
    const result = await collection.replaceOne(filter, this.deviceDocument(device));
    return result.matchedCount === 1 ? device : null;
  }

  async revokeDevice(userId: string, deviceId: string): Promise<DeviceRecord | null> {
    const collection = await this.devices();
    const revokedAt = new Date().toISOString();
    const filter = {
      userLookup: this.lookup(userId),
      deviceLookup: this.lookup(deviceId),
      stateLookup: this.stateLookup('active')
    };
    const document = await collection.findOne(filter, { projection: { _id: 0 } });
    if (!document) return null;
    const device: DeviceRecord = {
      ...this.deviceFromDocument(document),
      revokedAt
    };
    const result = await collection.replaceOne(filter, this.deviceDocument(device));
    return result.matchedCount === 1 ? device : null;
  }
}
