import { ed25519 } from '@noble/curves/ed25519.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { describe, expect, it } from 'vitest';
import { generateRecoveryPhrase } from './crypto';
import {
  base64UrlToBytes,
  deriveKeyIdentity,
  deriveKeyIdentityFromCredential,
  deriveKeyIdentityFromPrivateKey,
  signChallenge,
  signPqChallenge
} from './identity';

describe('key identity', () => {
  it('derives the same keypair from the same recovery phrase', () => {
    const phrase = generateRecoveryPhrase();
    const first = deriveKeyIdentity(phrase);
    const second = deriveKeyIdentity(phrase);
    expect(second.publicKeyBase64).toBe(first.publicKeyBase64);
    expect(second.privateKey).toEqual(first.privateKey);
    expect(second.privateKeyHex).toBe(first.privateKeyHex);
  });

  it('derives the same identity from the displayed private key', () => {
    const original = deriveKeyIdentity(generateRecoveryPhrase());
    const fromPrivateKey = deriveKeyIdentityFromPrivateKey(original.privateKeyHex);

    expect(fromPrivateKey.publicKeyBase64).toBe(original.publicKeyBase64);
    expect(fromPrivateKey.privateKey).toEqual(original.privateKey);
    expect(fromPrivateKey.recoveryPhrase).toBe(original.recoveryPhrase);
    expect(deriveKeyIdentityFromCredential(original.privateKeyHex).publicKeyBase64).toBe(original.publicKeyBase64);
  });

  it('signs a challenge that the public key verifies', () => {
    const identity = deriveKeyIdentity(generateRecoveryPhrase());
    const challenge = 'zta-challenge-v1.example.123.nonce.signature';
    const signature = signChallenge(identity, challenge);
    expect(ed25519.verify(base64UrlToBytes(signature), new TextEncoder().encode(challenge), identity.publicKey)).toBe(true);
  });

  it('derives a deterministic ML-DSA key pair from the same recovery credential', () => {
    const first = deriveKeyIdentity(generateRecoveryPhrase());
    const second = deriveKeyIdentityFromCredential(first.recoveryPhrase);

    expect(second.pqPublicKeyBase64).toBe(first.pqPublicKeyBase64);
    expect(second.pqPrivateKey).toEqual(first.pqPrivateKey);
  });

  it('signs the challenge with ML-DSA-65', () => {
    const identity = deriveKeyIdentity(generateRecoveryPhrase());
    const challenge = 'zta-challenge-v2.classical.pq.123.nonce.signature';
    const signature = signPqChallenge(identity, challenge);

    expect(ml_dsa65.verify(
      base64UrlToBytes(signature),
      new TextEncoder().encode(challenge),
      identity.pqPublicKey
    )).toBe(true);
  });
});
