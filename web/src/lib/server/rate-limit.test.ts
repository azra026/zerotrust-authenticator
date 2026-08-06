import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkRateLimit, enforceRateLimit, resetRateLimits } from './rate-limit';

describe('rate limiting', () => {
  afterEach(() => {
    resetRateLimits();
    vi.useRealTimers();
  });

  it('allows requests up to the configured limit and rejects the next request', async () => {
    const options = { limit: 2, windowMs: 60_000 };

    expect(checkRateLimit('test', 'client', options).allowed).toBe(true);
    expect(checkRateLimit('test', 'client', options).remaining).toBe(0);

    const response = enforceRateLimit('test', 'client', options);
    expect(response?.status).toBe(429);
    expect(response?.headers.get('retry-after')).toBe('60');
    await expect(response?.json()).resolves.toEqual({ error: 'Too many requests' });
  });

  it('keeps scopes and clients isolated', () => {
    const options = { limit: 1, windowMs: 60_000 };

    expect(checkRateLimit('scope-a', 'client', options).allowed).toBe(true);
    expect(checkRateLimit('scope-a', 'other-client', options).allowed).toBe(true);
    expect(checkRateLimit('scope-b', 'client', options).allowed).toBe(true);
    expect(checkRateLimit('scope-a', 'client', options).allowed).toBe(false);
  });

  it('starts a fresh window after expiry', () => {
    vi.useFakeTimers();
    const options = { limit: 1, windowMs: 1_000 };

    expect(checkRateLimit('test', 'client', options).allowed).toBe(true);
    expect(checkRateLimit('test', 'client', options).allowed).toBe(false);

    vi.advanceTimersByTime(1_000);
    expect(checkRateLimit('test', 'client', options).allowed).toBe(true);
  });
});
