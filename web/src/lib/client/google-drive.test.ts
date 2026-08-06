import { afterEach, describe, expect, it, vi } from 'vitest';
import { readGoogleDriveVault, writeGoogleDriveVault } from './google-drive';
import type { EncryptedVaultEnvelope } from '$lib/shared/types';

const envelope: EncryptedVaultEnvelope = {
  formatVersion: 1,
  algorithm: 'AES-256-GCM',
  nonce: 'AAAAAAAAAAAAAAAA',
  ciphertext: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
};

const recoveryEnvelope: EncryptedVaultEnvelope = {
  ...envelope,
  wrappedVaultKey: 'wrapped-vault-key',
  recoveryAlgorithm: 'HKDF-SHA-256-AES-KW'
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Google Drive vault storage', () => {
  it('reads the encrypted vault from the app-data folder', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [{ id: 'drive-file-1' }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        format: 'zero-trust-authenticator-drive-v1',
        revision: 3,
        updatedAt: '2026-08-06T00:00:00.000Z',
        envelope
      })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(readGoogleDriveVault('token')).resolves.toEqual({
      fileId: 'drive-file-1',
      revision: 3,
      updatedAt: '2026-08-06T00:00:00.000Z',
      envelope
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('spaces=appDataFolder');
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ headers: { authorization: 'Bearer token' } });
  });

  it('creates a ciphertext-only app-data file without a server request', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ id: 'drive-file-1' })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(writeGoogleDriveVault('token', null, envelope, 1)).resolves.toMatchObject({
      fileId: 'drive-file-1',
      revision: 1,
      envelope
    });
    const request = fetchMock.mock.calls[0];
    expect(String(request?.[0])).toContain('uploadType=multipart');
    expect(request?.[1]).toMatchObject({ method: 'POST' });
    expect(String(request?.[1]?.body)).toContain('zero-trust-authenticator-drive-v1');
    expect(String(request?.[1]?.body)).toContain('appDataFolder');
  });

  it('preserves the recovery-wrapped vault key in the Drive mirror', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ id: 'drive-file-2' })));
    vi.stubGlobal('fetch', fetchMock);

    await writeGoogleDriveVault('token', null, recoveryEnvelope, 2);

    expect(String(fetchMock.mock.calls[0]?.[1]?.body)).toContain('wrapped-vault-key');
    expect(String(fetchMock.mock.calls[0]?.[1]?.body)).toContain('HKDF-SHA-256-AES-KW');
  });
});
