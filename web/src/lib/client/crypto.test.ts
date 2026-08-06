import { describe, expect, it } from 'vitest';
import {
  decryptVault,
  encryptVault,
  generateRecoveryPhrase,
  generateVaultKey,
  isValidRecoveryPhrase,
  unwrapVaultKey,
  wrapVaultKey
} from './crypto';
import { createEmptyVault } from '$lib/shared/types';

describe('vault crypto', () => {
  it('generates a valid 24-word recovery phrase', () => {
    const phrase = generateRecoveryPhrase();
    expect(phrase.split(' ')).toHaveLength(24);
    expect(isValidRecoveryPhrase(phrase)).toBe(true);
  });

  it('normalizes case and copied list numbering in recovery phrases', () => {
    const phrase = generateRecoveryPhrase();
    const copiedList = phrase
      .split(' ')
      .map((word, index) => `${index + 1}. ${word.toUpperCase()}`)
      .join('\n');

    expect(isValidRecoveryPhrase(copiedList)).toBe(true);
  });

  it('wraps and unwraps the vault key with the recovery phrase', async () => {
    const phrase = generateRecoveryPhrase();
    const key = await generateVaultKey();
    const wrapped = await wrapVaultKey(key, phrase);
    const unwrapped = await unwrapVaultKey(wrapped, phrase);
    const vault = createEmptyVault();
    const envelope = await encryptVault(vault, key);
    await expect(decryptVault(envelope, unwrapped)).resolves.toEqual(vault);
    await expect(unwrapVaultKey(wrapped, generateRecoveryPhrase())).rejects.toThrow();
  });

  it('supports recovery-wrapped envelopes for browser-independent vault unlock', async () => {
    const phrase = generateRecoveryPhrase();
    const key = await generateVaultKey();
    const envelope = await encryptVault(createEmptyVault(), key);
    envelope.wrappedVaultKey = await wrapVaultKey(key, phrase);
    envelope.recoveryAlgorithm = 'HKDF-SHA-256-AES-KW';

    const recoveredKey = await unwrapVaultKey(envelope.wrappedVaultKey, phrase);
    await expect(decryptVault(envelope, recoveredKey)).resolves.toEqual(createEmptyVault());
    expect(envelope.recoveryAlgorithm).toBe('HKDF-SHA-256-AES-KW');
  });

  it('rejects tampered ciphertext', async () => {
    const key = await generateVaultKey();
    const envelope = await encryptVault(createEmptyVault(), key);
    envelope.ciphertext = `${envelope.ciphertext.slice(0, -2)}AA`;
    await expect(decryptVault(envelope, key)).rejects.toThrow();
  });
});
