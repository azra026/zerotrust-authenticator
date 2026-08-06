import type { Handle } from '@sveltejs/kit';
import { getSessionCookie, verifySessionToken } from '$lib/server/auth/session';
import { getConfig } from '$lib/server/config';
import { getStorage } from '$lib/server/storage';

export const handle: Handle = async ({ event, resolve }) => {
  const token = getSessionCookie(event.cookies);
  event.locals.userId = null;
  const claims = token ? verifySessionToken(token) : null;
  if (claims) {
    const session = await getStorage().getSession(claims.sessionId);
    if (session?.userId === claims.userId) event.locals.userId = claims.userId;
  }
  const response = await resolve(event);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (getConfig().cookieSecure) {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return response;
};
