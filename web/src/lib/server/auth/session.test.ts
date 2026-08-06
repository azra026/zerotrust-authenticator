import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({
  env: {
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://localhost:27017',
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64url'),
    SESSION_SECRET: Buffer.from('0123456789abcdef0123456789abcdef').toString('base64url'),
    COOKIE_SECURE: 'false'
  }
}));

import { createSessionToken, verifySessionToken } from './session';

describe('server sessions', () => {
  it('verifies a signed token and exposes its claims', () => {
    const token = createSessionToken('user-1', 'session-1');
    expect(verifySessionToken(token)).toMatchObject({ userId: 'user-1', sessionId: 'session-1' });
  });

  it('rejects tampering and future-issued tokens', () => {
    const token = createSessionToken('user-1', 'session-1');
    const [encodedUserId, encodedSessionId, , signature] = token.split('.');
    expect(verifySessionToken(`${encodedUserId}x.${encodedSessionId}.1.${signature}`)).toBeNull();
    expect(verifySessionToken(createSessionToken('user-1', 'session-1', Date.now() + 120_000))).toBeNull();
  });
});
