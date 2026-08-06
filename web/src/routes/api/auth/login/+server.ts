import { json } from '@sveltejs/kit';
import { verifyChallenge } from '$lib/server/auth/challenge';
import {
  isValidPqPublicKey,
  isValidPqSignature,
  isValidPublicKey,
  isValidSignature,
  verifyKeySignature,
  verifyPqSignature
} from '$lib/server/auth/key';
import { issueSession } from '$lib/server/auth/session';
import { AUTH_JSON_BODY_MAX_BYTES, errorResponse, parseJsonBody } from '$lib/server/http';
import { AUTH_RATE_LIMITS, enforceRateLimit } from '$lib/server/rate-limit';
import { getStorage } from '$lib/server/storage';

export async function POST({ request, cookies, getClientAddress }) {
  const limited = enforceRateLimit('auth-login', getClientAddress(), AUTH_RATE_LIMITS.login);
  if (limited) return limited;

  const parsed = await parseJsonBody<{
    publicKey?: unknown;
    pqPublicKey?: unknown;
    challenge?: unknown;
    signature?: unknown;
    pqSignature?: unknown;
  }>(request, AUTH_JSON_BODY_MAX_BYTES);
  if ('error' in parsed) return parsed.error;
  const body = parsed.body;
  const hasPqSignature = body.pqPublicKey !== undefined || body.pqSignature !== undefined;
  if (!isValidPublicKey(body.publicKey) || typeof body.challenge !== 'string' || !isValidSignature(body.signature)) {
    return errorResponse('Invalid key authentication payload', 400);
  }
  let pqPublicKey: string | undefined;
  let pqSignature: string | undefined;
  if (hasPqSignature) {
    if (!isValidPqPublicKey(body.pqPublicKey) || !isValidPqSignature(body.pqSignature)) {
      return errorResponse('Invalid key authentication payload', 400);
    }
    pqPublicKey = body.pqPublicKey;
    pqSignature = body.pqSignature;
  }
  if (
    !verifyChallenge(body.challenge, body.publicKey, pqPublicKey) ||
    !verifyKeySignature(body.publicKey, body.challenge, body.signature)
  ) {
    return errorResponse('Key authentication failed', 401);
  }

  const storage = getStorage();
  let account = await storage.getAccountByPublicKey(body.publicKey);
  if (!account) return errorResponse('Account not found', 401);
  if (account.pqPublicKey) {
    if (
      !pqPublicKey ||
      !pqSignature ||
      account.pqPublicKey !== pqPublicKey ||
      !verifyPqSignature(pqPublicKey, body.challenge, pqSignature)
    ) {
      return errorResponse('Post-quantum key authentication required', 401);
    }
  } else if (pqPublicKey && pqSignature) {
    if (!verifyPqSignature(pqPublicKey, body.challenge, pqSignature)) {
      return errorResponse('Key authentication failed', 401);
    }
    account = (await storage.upgradeAccountPqPublicKey(account.userId, pqPublicKey)) ?? account;
  }
  if (!(await storage.consumeChallenge(body.challenge))) return errorResponse('Authentication challenge expired or already used', 401);
  await issueSession(cookies, account.userId, storage);
  return json({ userId: account.userId, publicKey: account.publicKey });
}
