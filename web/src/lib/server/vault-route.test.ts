import { describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({
  getAccountById: vi.fn().mockResolvedValue({ userId: 'user-1' }),
  getVault: vi.fn(),
  putVault: vi.fn().mockResolvedValue({
    revision: 8,
    contentHash: 'hash-8',
    updatedAt: '2026-08-07T00:00:00.000Z'
  })
}));

vi.mock('$lib/server/config', () => ({
  getConfig: () => ({ vaultMaxBytes: 64 * 1024 })
}));

vi.mock('$lib/server/storage', () => ({
  getStorage: () => storage
}));

import { PUT } from '../../routes/api/vault/+server';

const envelope = {
  formatVersion: 1 as const,
  algorithm: 'AES-256-GCM' as const,
  nonce: Buffer.alloc(12).toString('base64'),
  ciphertext: Buffer.alloc(18).toString('base64')
};

function event(headers: HeadersInit): Parameters<typeof PUT>[0] {
  return {
    request: new Request('http://localhost/api/vault', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ envelope })
    }),
    locals: { userId: 'user-1' }
  } as Parameters<typeof PUT>[0];
}

describe('PUT /api/vault', () => {
  it('accepts the fallback revision header when If-Match is absent', async () => {
    const response = await PUT(event({ 'x-vault-revision': '7' }));

    expect(response.status).toBe(200);
    expect(storage.putVault).toHaveBeenCalledWith('user-1', 7, envelope, expect.any(String));
  });

  it('still rejects a missing or malformed revision', async () => {
    const missing = await PUT(event({}));
    const malformed = await PUT(event({ 'x-vault-revision': 'not-a-revision' }));

    expect(missing.status).toBe(428);
    expect(malformed.status).toBe(428);
    expect(storage.putVault).toHaveBeenCalledTimes(1);
  });
});
