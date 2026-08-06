import { describe, expect, it } from 'vitest';
import { DataEncryption } from './encryption';

const key = Buffer.alloc(32, 7).toString('base64url');

describe('database encryption', () => {
  it('encrypts and decrypts values without storing plaintext', () => {
    const encryption = new DataEncryption(key);
    const value = { email: 'person@example.com', approved: true, nested: [1, 2, 3] };
    const encrypted = encryption.encrypt(value);

    expect(JSON.stringify(encrypted)).not.toContain('person@example.com');
    expect(encryption.decrypt<typeof value>(encrypted)).toEqual(value);
  });

  it('uses randomized ciphertext and stable keyed lookups', () => {
    const encryption = new DataEncryption(key);
    const first = encryption.encrypt('same value');
    const second = encryption.encrypt('same value');

    expect(first).not.toEqual(second);
    expect(encryption.lookup('same value')).toBe(encryption.lookup('same value'));
    expect(encryption.lookup('same value')).not.toBe(encryption.lookup('other value'));
  });

  it('binds new ciphertext to its field context and authenticates records', () => {
    const encryption = new DataEncryption(key);
    const encrypted = encryption.encrypt('secret', 'accounts.email');

    expect(encryption.decrypt(encrypted, 'accounts.email')).toBe('secret');
    expect(() => encryption.decrypt(encrypted, 'accounts.displayName')).toThrow();

    const payload = JSON.stringify({ value: encrypted });
    const mac = encryption.mac(payload, 'accounts');
    expect(encryption.verifyMac(payload, 'accounts', mac)).toBe(true);
    expect(encryption.verifyMac(`${payload}.changed`, 'accounts', mac)).toBe(false);
  });

  it('rejects an incorrect key', () => {
    const encrypted = new DataEncryption(key).encrypt('secret');
    const otherKey = Buffer.alloc(32, 8).toString('base64url');

    expect(() => new DataEncryption(otherKey).decrypt(encrypted)).toThrow();
  });
});
