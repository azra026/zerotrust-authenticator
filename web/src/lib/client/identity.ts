import { ed25519 } from '@noble/curves/ed25519.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { entropyToMnemonic, mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { base64UrlToBytes, bytesToBase64Url, isValidRecoveryPhrase, normalizeRecoveryPhrase } from './crypto';

export interface KeyIdentity {
  recoveryPhrase: string;
  privateKey: Uint8Array;
  privateKeyHex: string;
  publicKey: Uint8Array;
  publicKeyBase64: string;
  pqPrivateKey: Uint8Array;
  pqPublicKey: Uint8Array;
  pqPublicKeyBase64: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(value: string): Uint8Array {
  const normalized = value.trim().replace(/^0x/i, '').replace(/\s+/g, '');
  if (!/^[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error('Invalid private key. Enter the 64-character hexadecimal Ed25519 private key.');
  }

  const bytes = new Uint8Array(32);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(normalized.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function identityFromPrivateKey(privateKey: Uint8Array): KeyIdentity {
  const normalizedPrivateKey = Uint8Array.from(privateKey);
  const recoveryPhrase = entropyToMnemonic(normalizedPrivateKey, wordlist);
  const publicKey = ed25519.getPublicKey(normalizedPrivateKey);
  const pqKeys = ml_dsa65.keygen(normalizedPrivateKey);
  return {
    recoveryPhrase,
    privateKey: normalizedPrivateKey,
    privateKeyHex: bytesToHex(normalizedPrivateKey),
    publicKey,
    publicKeyBase64: bytesToBase64Url(publicKey),
    pqPrivateKey: pqKeys.secretKey,
    pqPublicKey: pqKeys.publicKey,
    pqPublicKeyBase64: bytesToBase64Url(pqKeys.publicKey)
  };
}

export function deriveKeyIdentity(phrase: string): KeyIdentity {
  const recoveryPhrase = normalizeRecoveryPhrase(phrase);
  if (!isValidRecoveryPhrase(recoveryPhrase)) throw new Error('Invalid recovery phrase');
  const identity = identityFromPrivateKey(mnemonicToEntropy(recoveryPhrase, wordlist));
  return { ...identity, recoveryPhrase };
}

export function deriveKeyIdentityFromPrivateKey(privateKey: string): KeyIdentity {
  return identityFromPrivateKey(hexToBytes(privateKey));
}

export function deriveKeyIdentityFromCredential(credential: string): KeyIdentity {
  const normalized = normalizeRecoveryPhrase(credential);
  return isValidRecoveryPhrase(normalized)
    ? deriveKeyIdentity(normalized)
    : deriveKeyIdentityFromPrivateKey(credential);
}

export function signChallenge(identity: KeyIdentity, challenge: string): string {
  return bytesToBase64Url(ed25519.sign(new TextEncoder().encode(challenge), identity.privateKey));
}

export function signPqChallenge(identity: KeyIdentity, challenge: string): string {
  return bytesToBase64Url(ml_dsa65.sign(new TextEncoder().encode(challenge), identity.pqPrivateKey));
}

export { base64UrlToBytes };
