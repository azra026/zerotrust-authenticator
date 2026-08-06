import { describe, expect, it, vi } from 'vitest';

const testEnv = vi.hoisted(() => ({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017',
  MONGODB_DB: 'test',
  MONGODB_CHECKPOINT_URI: 'mongodb://localhost:27018',
  MONGODB_CHECKPOINT_DB: 'test_integrity',
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64url'),
  SESSION_SECRET: Buffer.from('0123456789abcdef0123456789abcdef').toString('base64url'),
  COOKIE_SECURE: 'false',
  VAULT_MAX_BYTES: '65536'
}));

vi.mock('$env/dynamic/private', () => ({ env: testEnv }));

import { getConfig } from './config';

describe('runtime security configuration', () => {
  it('accepts a strong non-production configuration', () => {
    expect(getConfig()).toMatchObject({ cookieSecure: false, checkpointMongoDb: 'test_integrity' });
  });

  it('rejects the documented placeholder secret', () => {
    testEnv.SESSION_SECRET = 'replace-with-at-least-32-random-characters';
    expect(() => getConfig()).toThrow(/SESSION_SECRET/);
    testEnv.SESSION_SECRET = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64url');
  });

  it('requires a separate checkpoint store and secure cookies in production', () => {
    testEnv.NODE_ENV = 'production';
    testEnv.MONGODB_CHECKPOINT_URI = '';
    expect(() => getConfig()).toThrow(/MONGODB_CHECKPOINT_URI/);

    testEnv.MONGODB_CHECKPOINT_URI = 'mongodb://localhost:27018';
    expect(() => getConfig()).toThrow(/COOKIE_SECURE/);

    testEnv.NODE_ENV = 'test';
    testEnv.COOKIE_SECURE = 'false';
  });
});
