import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ENCRYPTION_ALGORITHM = 'AES-256-GCM' as const;
const LEGACY_ENCRYPTION_VERSION = 1 as const;
const ENCRYPTION_VERSION = 2 as const;
const KEY_BYTES = 32;
const IV_BYTES = 12;

export interface EncryptedValue {
  v: typeof LEGACY_ENCRYPTION_VERSION | typeof ENCRYPTION_VERSION;
  alg: typeof ENCRYPTION_ALGORITHM;
  iv: string;
  data: string;
  tag: string;
  ctx?: string;
}

function decodeKey(value: string): Buffer {
  const normalized = value.trim();
  const candidates = /^[0-9a-f]{64}$/i.test(normalized)
    ? [Buffer.from(normalized, 'hex')]
    : [Buffer.from(normalized, 'base64url'), Buffer.from(normalized, 'base64')];
  const key = candidates.find((candidate) => candidate.length === KEY_BYTES);
  if (!key) {
    throw new Error('DATA_ENCRYPTION_KEY must decode to exactly 32 bytes (base64url, base64, or 64-character hex)');
  }
  return key;
}

function encode(bytes: Buffer): string {
  return bytes.toString('base64url');
}

function decode(value: string): Buffer {
  return Buffer.from(value, 'base64url');
}

export class DataEncryption {
  private readonly encryptionKey: Buffer;
  private readonly lookupKey: Buffer;
  private readonly integrityKey: Buffer;

  constructor(masterKey: string) {
    const key = decodeKey(masterKey);
    this.encryptionKey = createHmac('sha256', key).update('zta/application-encryption/v1').digest();
    this.lookupKey = createHmac('sha256', key).update('zta/application-lookups/v1').digest();
    this.integrityKey = createHmac('sha256', key).update('zta/application-integrity/v1').digest();
  }

  encrypt(value: unknown, context?: string): EncryptedValue {
    const plaintext = JSON.stringify(value);
    if (plaintext === undefined) throw new Error('Cannot encrypt undefined');

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    if (context) cipher.setAAD(Buffer.from(context, 'utf8'));
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);

    return {
      v: ENCRYPTION_VERSION,
      alg: ENCRYPTION_ALGORITHM,
      iv: encode(iv),
      data: encode(data),
      tag: encode(cipher.getAuthTag()),
      ...(context ? { ctx: context } : {})
    };
  }

  decrypt<T>(value: EncryptedValue, context?: string): T {
    if (
      !value ||
      (value.v !== LEGACY_ENCRYPTION_VERSION && value.v !== ENCRYPTION_VERSION) ||
      value.alg !== ENCRYPTION_ALGORITHM ||
      typeof value.iv !== 'string' ||
      typeof value.data !== 'string' ||
      typeof value.tag !== 'string'
    ) {
      throw new Error('Invalid encrypted database value');
    }

    if (value.v === ENCRYPTION_VERSION && value.ctx !== context) {
      throw new Error('Encrypted database value context mismatch');
    }

    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, decode(value.iv));
    if (value.v === ENCRYPTION_VERSION && context) decipher.setAAD(Buffer.from(context, 'utf8'));
    decipher.setAuthTag(decode(value.tag));
    const plaintext = Buffer.concat([decipher.update(decode(value.data)), decipher.final()]).toString('utf8');
    return JSON.parse(plaintext) as T;
  }

  lookup(value: string): string {
    return createHmac('sha256', this.lookupKey).update(value, 'utf8').digest('base64url');
  }

  mac(payload: string, context: string): string {
    return createHmac('sha256', this.integrityKey)
      .update(context, 'utf8')
      .update('\0', 'utf8')
      .update(payload, 'utf8')
      .digest('base64url');
  }

  verifyMac(payload: string, context: string, providedMac: string): boolean {
    const expected = Buffer.from(this.mac(payload, context), 'base64url');
    const provided = Buffer.from(providedMac, 'base64url');
    return provided.length === expected.length && timingSafeEqual(provided, expected);
  }
}
