import { clearSessionCookie, getSessionCookie, verifySessionToken } from '$lib/server/auth/session';
import { getStorage } from '$lib/server/storage';

export async function POST({ cookies }) {
  const token = getSessionCookie(cookies);
  const claims = token ? verifySessionToken(token) : null;
  try {
    if (claims) await getStorage().revokeSession(claims.sessionId);
  } catch {
    clearSessionCookie(cookies);
    return new Response(JSON.stringify({ error: 'Session revocation temporarily unavailable' }), {
      status: 503,
      headers: { 'content-type': 'application/json' }
    });
  }
  clearSessionCookie(cookies);
  return new Response(null, { status: 204 });
}
