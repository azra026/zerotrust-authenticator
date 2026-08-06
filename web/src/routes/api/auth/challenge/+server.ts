import { json } from '@sveltejs/kit';
import { CHALLENGE_MAX_AGE_MS, createChallenge } from '$lib/server/auth/challenge';
import { isValidPqPublicKey, isValidPublicKey } from '$lib/server/auth/key';
import { errorResponse } from '$lib/server/http';
import { AUTH_RATE_LIMITS, enforceRateLimit } from '$lib/server/rate-limit';
import { getStorage } from '$lib/server/storage';

export async function GET({ url, getClientAddress }) {
  const limited = enforceRateLimit('auth-challenge', getClientAddress(), AUTH_RATE_LIMITS.challenge);
  if (limited) return limited;

  const publicKey = url.searchParams.get('publicKey');
  const pqPublicKey = url.searchParams.get('pqPublicKey') ?? undefined;
  if (!isValidPublicKey(publicKey)) return errorResponse('A valid public key is required', 400);
  if (pqPublicKey !== undefined && !isValidPqPublicKey(pqPublicKey)) {
    return errorResponse('A valid post-quantum public key is required', 400);
  }
  const challenge = createChallenge(publicKey, pqPublicKey);
  await getStorage().storeChallenge(challenge, new Date(Date.now() + CHALLENGE_MAX_AGE_MS));
  return json({ challenge });
}
