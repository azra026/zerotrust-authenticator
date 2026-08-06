import { ENVELOPE_ALGORITHM, ENVELOPE_FORMAT_VERSION, type EncryptedVaultEnvelope } from '$lib/shared/types';

const base64Pattern = /^[A-Za-z0-9+/]+={0,2}$/;

function isBase64(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length % 4 === 0 && base64Pattern.test(value);
}

export function isValidEnvelope(value: unknown): value is EncryptedVaultEnvelope {
  if (!value || typeof value !== 'object') return false;
  const envelope = value as Partial<EncryptedVaultEnvelope>;
  if (envelope.formatVersion !== ENVELOPE_FORMAT_VERSION) return false;
  if (envelope.algorithm !== ENVELOPE_ALGORITHM) return false;
  if (!isBase64(envelope.nonce) || !isBase64(envelope.ciphertext)) return false;
  if (Buffer.from(envelope.nonce, 'base64').length !== 12) return false;
  if (envelope.ciphertext.length < 24) return false;
  if (envelope.wrappedVaultKey !== undefined && !isBase64(envelope.wrappedVaultKey)) return false;
  if (envelope.recoveryAlgorithm !== undefined && envelope.recoveryAlgorithm !== 'HKDF-SHA-256-AES-KW') return false;
  return true;
}

