import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getConfig } from '$lib/server/config';

export const CHALLENGE_MAX_AGE_MS = 5 * 60 * 1000;

function sign(payload: string): string {
  return createHmac('sha256', getConfig().sessionSecret).update(payload).digest('base64url');
}

export function createChallenge(publicKey: string, pqPublicKey?: string): string {
  const payload = pqPublicKey
    ? `zta-challenge-v2.${publicKey}.${pqPublicKey}.${Date.now()}.${randomBytes(32).toString('base64url')}`
    : `zta-challenge-v1.${publicKey}.${Date.now()}.${randomBytes(32).toString('base64url')}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyChallenge(challenge: string, publicKey: string, pqPublicKey?: string): boolean {
  const parts = challenge.split('.');
  const isPqChallenge = parts[0] === 'zta-challenge-v2';
  if (isPqChallenge) {
    if (parts.length !== 6 || !pqPublicKey || parts[1] !== publicKey || parts[2] !== pqPublicKey) return false;
  } else if (parts.length !== 5 || parts[0] !== 'zta-challenge-v1' || pqPublicKey || parts[1] !== publicKey) {
    return false;
  }

  const timestampIndex = isPqChallenge ? 3 : 2;
  const providedSignature = parts.at(-1);
  if (!providedSignature) return false;
  const timestamp = parts[timestampIndex];
  const payload = parts.slice(0, -1).join('.');
  const expectedSignature = sign(payload);
  const provided = Buffer.from(providedSignature, 'base64url');
  const expected = Buffer.from(expectedSignature, 'base64url');
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return false;
  const issuedAt = Number(timestamp);
  return Number.isSafeInteger(issuedAt) && issuedAt <= Date.now() && Date.now() - issuedAt <= CHALLENGE_MAX_AGE_MS;
}
