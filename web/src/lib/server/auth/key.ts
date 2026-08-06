import { ed25519 } from '@noble/curves/ed25519.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { base64url } from 'jose';

function isValidEncodedBytes(value: unknown, byteLength: number): value is string {
  if (typeof value !== 'string' || value.length !== Math.ceil((byteLength * 8) / 6)) return false;
  try {
    return base64url.decode(value).length === byteLength;
  } catch {
    return false;
  }
}

export function isValidPublicKey(value: unknown): value is string {
  return isValidEncodedBytes(value, 32);
}

export function isValidPqPublicKey(value: unknown): value is string {
  return isValidEncodedBytes(value, ml_dsa65.lengths.publicKey!);
}

export function isValidSignature(value: unknown): value is string {
  return isValidEncodedBytes(value, 64);
}

export function isValidPqSignature(value: unknown): value is string {
  return isValidEncodedBytes(value, ml_dsa65.lengths.signature!);
}

export function verifyKeySignature(publicKey: string, challenge: string, signature: string): boolean {
  try {
    return ed25519.verify(base64url.decode(signature), new TextEncoder().encode(challenge), base64url.decode(publicKey));
  } catch {
    return false;
  }
}

export function verifyPqSignature(pqPublicKey: string, challenge: string, signature: string): boolean {
  try {
    return ml_dsa65.verify(
      base64url.decode(signature),
      new TextEncoder().encode(challenge),
      base64url.decode(pqPublicKey)
    );
  } catch {
    return false;
  }
}
