import { json } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { issueSession } from '$lib/server/auth/session';
import { AUTH_JSON_BODY_MAX_BYTES, errorResponse, parseJsonBody } from '$lib/server/http';
import { AUTH_RATE_LIMITS, enforceRateLimit } from '$lib/server/rate-limit';
import { getStorage } from '$lib/server/storage';
import { isValidPqPublicKey, isValidPublicKey } from '$lib/server/auth/key';
import type { AccountRecord } from '$lib/shared/types';

export async function POST({ request, cookies, getClientAddress }) {
  const limited = enforceRateLimit('auth-register', getClientAddress(), AUTH_RATE_LIMITS.register);
  if (limited) return limited;

  const parsed = await parseJsonBody<{ publicKey?: unknown; pqPublicKey?: unknown }>(request, AUTH_JSON_BODY_MAX_BYTES);
  if ('error' in parsed) return parsed.error;
  const body = parsed.body;
  if (!isValidPublicKey(body.publicKey) || !isValidPqPublicKey(body.pqPublicKey)) {
    return errorResponse('Valid classical and post-quantum public keys are required', 400);
  }
  const storage = getStorage();
  if (await storage.getAccountByPublicKey(body.publicKey)) return errorResponse('That key already has an account', 409);

  const account: AccountRecord = {
    userId: randomUUID(),
    email: null,
    displayName: null,
    passwordHash: null,
    authProvider: 'key',
    providerSubject: null,
    publicKey: body.publicKey,
    pqPublicKey: body.pqPublicKey,
    createdAt: new Date().toISOString()
  };
  const created = await storage.createAccount(account);
  if (!created) return errorResponse('That key already has an account', 409);

  await issueSession(cookies, created.userId, storage);
  return json({ userId: created.userId, publicKey: created.publicKey }, { status: 201 });
}
