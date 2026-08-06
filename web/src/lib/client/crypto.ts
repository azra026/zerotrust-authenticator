import { generateMnemonic, mnemonicToEntropy, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import {
  ENVELOPE_ALGORITHM,
  ENVELOPE_FORMAT_VERSION,
  type EncryptedVaultEnvelope,
  type VaultDocument
} from '$lib/shared/types';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const recoverySalt = textEncoder.encode('zero-trust-authenticator/recovery/v1');
const recoveryInfo = textEncoder.encode('vault-key-wrapping-key');
const envelopeAssociatedData = textEncoder.encode('zero-trust-authenticator/vault/v1');

function bufferSource(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function generateRecoveryPhrase(): string {
  return generateMnemonic(wordlist, 256);
}

export function normalizeRecoveryPhrase(phrase: string): string {
  return phrase
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.replace(/^\d{1,2}[.)]?(?=[a-zA-Z])/, '').toLowerCase())
    .filter((word) => word && !/^\d{1,2}[.)]?$/.test(word))
    .join(' ');
}

export function isValidRecoveryPhrase(phrase: string): boolean {
  return validateMnemonic(normalizeRecoveryPhrase(phrase), wordlist);
}

async function deriveRecoveryWrappingKey(phrase: string): Promise<CryptoKey> {
  const normalized = normalizeRecoveryPhrase(phrase);
  if (!isValidRecoveryPhrase(normalized)) throw new Error('Invalid recovery phrase');

  const entropy = mnemonicToEntropy(normalized, wordlist);
  const material = await crypto.subtle.importKey('raw', bufferSource(entropy), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: bufferSource(recoverySalt), info: bufferSource(recoveryInfo) },
    material,
    { name: 'AES-KW', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

export async function generateVaultKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function encryptVault(
  vault: VaultDocument,
  vaultKey: CryptoKey
): Promise<EncryptedVaultEnvelope> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = textEncoder.encode(JSON.stringify(vault));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: bufferSource(nonce), additionalData: bufferSource(envelopeAssociatedData) },
    vaultKey,
    plaintext
  );

  return {
    formatVersion: ENVELOPE_FORMAT_VERSION,
    algorithm: ENVELOPE_ALGORITHM,
    nonce: bytesToBase64(nonce),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext))
  };
}

export async function decryptVault(
  envelope: EncryptedVaultEnvelope,
  vaultKey: CryptoKey
): Promise<VaultDocument> {
  const plaintext = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: bufferSource(base64ToBytes(envelope.nonce)),
      additionalData: bufferSource(envelopeAssociatedData)
    },
    vaultKey,
    bufferSource(base64ToBytes(envelope.ciphertext))
  );
  return JSON.parse(textDecoder.decode(plaintext)) as VaultDocument;
}

export async function wrapVaultKey(vaultKey: CryptoKey, phrase: string): Promise<string> {
  const wrappingKey = await deriveRecoveryWrappingKey(phrase);
  const wrapped = await crypto.subtle.wrapKey('raw', vaultKey, wrappingKey, 'AES-KW');
  return bytesToBase64(new Uint8Array(wrapped));
}

export async function unwrapVaultKey(
  wrappedVaultKey: string,
  phrase: string
): Promise<CryptoKey> {
  const wrappingKey = await deriveRecoveryWrappingKey(phrase);
  return crypto.subtle.unwrapKey(
    'raw',
    bufferSource(base64ToBytes(wrappedVaultKey)),
    wrappingKey,
    'AES-KW',
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (value.length % 4)) % 4);
  return base64ToBytes(padded);
}

export { base64ToBytes, bytesToBase64 };
