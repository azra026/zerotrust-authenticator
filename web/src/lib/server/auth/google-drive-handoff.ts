import type { Cookies } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';

const cookieName = 'zt_google_drive_handoff';
const cookiePath = '/api/auth/google/drive-token';
const maxAgeSeconds = 60;

type GoogleDriveHandoff = {
  accessToken: string;
  expiresIn: number;
};

function encode(value: GoogleDriveHandoff): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decode(value: string): GoogleDriveHandoff | null {
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<GoogleDriveHandoff>;
    if (typeof parsed.accessToken !== 'string' || typeof parsed.expiresIn !== 'number') return null;
    return { accessToken: parsed.accessToken, expiresIn: parsed.expiresIn };
  } catch {
    return null;
  }
}

export function setGoogleDriveHandoffCookie(cookies: Cookies, accessToken: string, expiresIn: number): void {
  const config = getConfig();
  cookies.set(cookieName, encode({ accessToken, expiresIn }), {
    path: cookiePath,
    httpOnly: true,
    sameSite: 'strict',
    secure: config.cookieSecure,
    maxAge: maxAgeSeconds
  });
}

export function consumeGoogleDriveHandoffCookie(cookies: Cookies): GoogleDriveHandoff | null {
  const value = cookies.get(cookieName);
  cookies.delete(cookieName, { path: cookiePath });
  return value ? decode(value) : null;
}
