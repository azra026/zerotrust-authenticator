import { createRemoteJWKSet, jwtVerify } from 'jose';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { json, redirect } from '@sveltejs/kit';
import { issueSession } from '$lib/server/auth/session';
import { setGoogleDriveHandoffCookie } from '$lib/server/auth/google-drive-handoff';
import { getConfig } from '$lib/server/config';
import { AUTH_RATE_LIMITS, enforceRateLimit } from '$lib/server/rate-limit';
import { getStorage } from '$lib/server/storage';
import { normalizeEmail } from '$lib/server/storage/types';
import type { AccountRecord } from '$lib/shared/types';
import { GOOGLE_DRIVE_SCOPE } from '$lib/shared/google';

const stateCookie = 'zt_oauth_state';
const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

function invalidAuth(reason = 'oauth') {
  return redirect(303, `/?auth_error=${encodeURIComponent(reason)}`);
}

function sameSecret(left: string | undefined, right: string | undefined): boolean {
  if (!left || !right) return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET({ cookies, getClientAddress }) {
  const limited = enforceRateLimit('auth-oauth-start', getClientAddress(), AUTH_RATE_LIMITS.oauthStart);
  if (limited) return limited;

  const config = getConfig();
  if (!config.oauthEnabled) return json({ error: 'Google authentication is disabled' }, { status: 404 });

  const state = randomUUID();
  cookies.set(stateCookie, state, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 600
  });
  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: config.oauthRedirectUri,
    response_type: 'code',
    scope: `openid email profile ${GOOGLE_DRIVE_SCOPE}`,
    state,
    access_type: 'online',
    prompt: 'select_account'
  });
  throw redirect(302, `https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

export async function POST({ url, cookies, getClientAddress }) {
  const limited = enforceRateLimit('auth-oauth-callback', getClientAddress(), AUTH_RATE_LIMITS.oauthCallback);
  if (limited) return limited;

  const config = getConfig();
  if (!config.oauthEnabled) return json({ error: 'Google authentication is disabled' }, { status: 404 });

  const providerError = url.searchParams.get('error');
  if (providerError) {
    return invalidAuth(providerError === 'access_denied' ? 'oauth_denied' : 'oauth');
  }

  const state = url.searchParams.get('state') ?? undefined;
  const expectedState = cookies.get(stateCookie);
  cookies.delete(stateCookie, { path: '/' });
  if (!sameSecret(state, expectedState)) return invalidAuth();

  const code = url.searchParams.get('code');
  if (!code) return invalidAuth();

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      redirect_uri: config.oauthRedirectUri,
      grant_type: 'authorization_code'
    })
  });
  if (!tokenResponse.ok) {
    console.error('Google OAuth token exchange failed', { status: tokenResponse.status });
    return invalidAuth('oauth_token');
  }
  const tokens = (await tokenResponse.json()) as { id_token?: string; access_token?: string; expires_in?: number };
  if (!tokens.id_token) return invalidAuth('oauth_token');

  try {
    const verified = await jwtVerify(tokens.id_token, googleJwks, {
      audience: config.googleClientId,
      issuer: ['https://accounts.google.com', 'accounts.google.com']
    });
    const subject = verified.payload.sub;
    const email = verified.payload.email;
    const emailVerified = verified.payload.email_verified;
    if (typeof subject !== 'string' || typeof email !== 'string' || emailVerified !== true) return invalidAuth();

    const storage = getStorage();
    let account = await storage.getAccountByProvider('oauth', subject);
    if (!account) {
      const normalizedEmail = normalizeEmail(email);
      const existing = await storage.getAccountByEmail(normalizedEmail);
      if (existing) return invalidAuth('oauth_account_exists');
      const candidate: AccountRecord = {
        userId: randomUUID(),
        email: normalizedEmail,
        displayName: typeof verified.payload.name === 'string' ? verified.payload.name : null,
        passwordHash: null,
        authProvider: 'oauth',
        providerSubject: subject,
        publicKey: null,
        pqPublicKey: null,
        createdAt: new Date().toISOString()
      };
      account = await storage.createAccount(candidate);
      if (!account) account = await storage.getAccountByProvider('oauth', subject);
    }
    if (!account) return invalidAuth();
    if (tokens.access_token) {
      setGoogleDriveHandoffCookie(cookies, tokens.access_token, tokens.expires_in ?? 3600);
    }
    await issueSession(cookies, account.userId, storage);
    throw redirect(303, '/');
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error) throw error;
    console.error('Google OAuth callback failed', error instanceof Error ? error.message : 'unknown error');
    return invalidAuth();
  }
}
