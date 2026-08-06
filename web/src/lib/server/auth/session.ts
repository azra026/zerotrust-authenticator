import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import type { StorageAdapter } from '$lib/server/storage/types';

const cookieName = 'zt_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const CLOCK_SKEW_SECONDS = 60;

export interface SessionClaims {
  userId: string;
  sessionId: string;
  issuedAt: number;
}

function encode(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function sign(payload: string): string {
  return createHmac('sha256', getConfig().sessionSecret).update(payload).digest('base64url');
}

export function createSessionId(): string {
  return randomBytes(32).toString('base64url');
}

export function createSessionToken(userId: string, sessionId: string, issuedAt = Date.now()): string {
  const payload = `${encode(userId)}.${encode(sessionId)}.${issuedAt}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [encodedUserId, encodedSessionId, timestamp, providedSignature] = parts;
  const payload = `${encodedUserId}.${encodedSessionId}.${timestamp}`;
  const expectedSignature = sign(payload);
  const provided = Buffer.from(providedSignature, 'base64url');
  const expected = Buffer.from(expectedSignature, 'base64url');
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  const issuedAt = Number(timestamp);
  const now = Date.now();
  if (
    !Number.isSafeInteger(issuedAt) ||
    issuedAt > now + CLOCK_SKEW_SECONDS * 1000 ||
    now - issuedAt > SESSION_MAX_AGE_SECONDS * 1000
  ) return null;

  try {
    const userId = Buffer.from(encodedUserId, 'base64url').toString('utf8');
    const sessionId = Buffer.from(encodedSessionId, 'base64url').toString('utf8');
    return userId && sessionId ? { userId, sessionId, issuedAt } : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(cookies: Cookies, userId: string, sessionId: string): void {
  const config = getConfig();
  cookies.set(cookieName, createSessionToken(userId, sessionId), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: SESSION_MAX_AGE_SECONDS
  });
}

export async function issueSession(cookies: Cookies, userId: string, storage: StorageAdapter): Promise<void> {
  const sessionId = createSessionId();
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  if (!(await storage.createSession(sessionId, userId, expiresAt))) {
    throw new Error('Unable to create an authenticated session');
  }
  setSessionCookie(cookies, userId, sessionId);
}

export function clearSessionCookie(cookies: Cookies): void {
  cookies.delete(cookieName, { path: '/' });
}

export function getSessionCookie(cookies: Cookies): string | undefined {
  return cookies.get(cookieName);
}
