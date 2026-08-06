import type { AccountRecord, DeviceRecord, EncryptedVaultEnvelope, VaultRecord } from '$lib/shared/types';

export interface StorageAdapter {
  getAccountById(userId: string): Promise<AccountRecord | null>;
  getAccountByEmail(email: string): Promise<AccountRecord | null>;
  getAccountByProvider(provider: AccountRecord['authProvider'], subject: string): Promise<AccountRecord | null>;
  getAccountByPublicKey(publicKey: string): Promise<AccountRecord | null>;
  upgradeAccountPqPublicKey(userId: string, pqPublicKey: string): Promise<AccountRecord | null>;
  createAccount(account: AccountRecord): Promise<AccountRecord | null>;
  createSession(sessionId: string, userId: string, expiresAt: Date): Promise<boolean>;
  getSession(sessionId: string): Promise<{ userId: string; expiresAt: Date } | null>;
  revokeSession(sessionId: string): Promise<boolean>;
  storeChallenge(challenge: string, expiresAt: Date): Promise<boolean>;
  consumeChallenge(challenge: string): Promise<boolean>;
  getVault(userId: string): Promise<VaultRecord | null>;
  putVault(
    userId: string,
    expectedRevision: number,
    envelope: EncryptedVaultEnvelope,
    contentHash: string
  ): Promise<VaultRecord | null>;
  listDevices(userId: string): Promise<DeviceRecord[]>;
  createDevice(device: DeviceRecord): Promise<DeviceRecord | null>;
  approveDevice(userId: string, deviceId: string, wrappedVaultKey: string | null): Promise<DeviceRecord | null>;
  revokeDevice(userId: string, deviceId: string): Promise<DeviceRecord | null>;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
