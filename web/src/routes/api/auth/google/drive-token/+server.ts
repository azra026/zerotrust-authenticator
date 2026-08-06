import { json } from '@sveltejs/kit';
import { consumeGoogleDriveHandoffCookie } from '$lib/server/auth/google-drive-handoff';
import { AUTH_RATE_LIMITS, enforceRateLimit } from '$lib/server/rate-limit';

export function POST({ cookies, locals, getClientAddress }) {
  const limited = enforceRateLimit('auth-drive-token', getClientAddress(), AUTH_RATE_LIMITS.driveToken);
  if (limited) return limited;

  if (!locals.userId) return json({ error: 'Authentication required' }, { status: 401 });

  const handoff = consumeGoogleDriveHandoffCookie(cookies);
  if (!handoff) return json({ error: 'Google Drive authorization is unavailable' }, { status: 404 });

  return json(
    { accessToken: handoff.accessToken, expiresIn: handoff.expiresIn },
    { headers: { 'cache-control': 'no-store' } }
  );
}
