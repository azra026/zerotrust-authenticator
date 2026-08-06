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

import { createChallenge, verifyChallenge } from './challenge';

describe('authentication challenges', () => {
  it('binds a challenge to both public keys', () => {
    const challenge = createChallenge('classical-key', 'pq-key');
    expect(verifyChallenge(challenge, 'classical-key', 'pq-key')).toBe(true);
    expect(verifyChallenge(challenge, 'other-key', 'pq-key')).toBe(false);
    expect(verifyChallenge(challenge, 'classical-key', 'other-pq-key')).toBe(false);
  });

  it('rejects a changed timestamp because the signed payload no longer matches', () => {
    const challenge = createChallenge('classical-key');
    const parts = challenge.split('.');
    parts[2] = String(Date.now() - 60 * 60 * 1000);
    expect(verifyChallenge(parts.join('.'), 'classical-key')).toBe(false);
  });
});
