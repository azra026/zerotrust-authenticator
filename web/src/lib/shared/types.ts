export const ENVELOPE_FORMAT_VERSION = 1;
export const ENVELOPE_ALGORITHM = 'AES-256-GCM';
export const DEFAULT_VAULT_CATEGORIES = ['Personal', 'Work'] as const;

export interface VaultEntry {
  id: string;
  issuer: string;
  account: string;
  secret: string;
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-512';
  digits: 6 | 8;
  period: number;
  category?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultDocument {
  version: 1;
  entries: VaultEntry[];
  tombstones: Record<string, string>;
  categories?: string[];
}

export interface EncryptedVaultEnvelope {
  formatVersion: typeof ENVELOPE_FORMAT_VERSION;
  algorithm: typeof ENVELOPE_ALGORITHM;
  nonce: string;
  ciphertext: string;
  wrappedVaultKey?: string;
  recoveryAlgorithm?: 'HKDF-SHA-256-AES-KW';
}

export interface AccountRecord {
  userId: string;
  email: string | null;
  displayName: string | null;
  passwordHash: string | null;
  authProvider: 'key' | 'oauth';
  providerSubject: string | null;
  publicKey: string | null;
  pqPublicKey: string | null;
  createdAt: string;
}

export interface VaultRecord {
  userId: string;
  revision: number;
  envelope: EncryptedVaultEnvelope;
  contentHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceRecord {
  deviceId: string;
  userId: string;
  displayName: string;
  platform: string;
  publicKey: string;
  algorithm: string;
  wrappedVaultKey: string | null;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  approved: boolean;
}

export function createEmptyVault(): VaultDocument {
  return { version: 1, entries: [], tombstones: {}, categories: [...DEFAULT_VAULT_CATEGORIES] };
}
