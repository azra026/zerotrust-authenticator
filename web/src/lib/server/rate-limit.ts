import { errorResponse } from './http';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

const MAX_BUCKETS = 10_000;
const buckets = new Map<string, RateLimitBucket>();

export const AUTH_RATE_LIMITS = {
  challenge: { limit: 20, windowMs: 60_000 },
  login: { limit: 10, windowMs: 60_000 },
  register: { limit: 5, windowMs: 60 * 60_000 },
  oauthStart: { limit: 10, windowMs: 10 * 60_000 },
  oauthCallback: { limit: 10, windowMs: 10 * 60_000 },
  driveToken: { limit: 30, windowMs: 60_000 }
} as const satisfies Record<string, RateLimitOptions>;

function evictExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

export function checkRateLimit(
  scope: string,
  clientKey: string,
  options: RateLimitOptions,
  now = Date.now()
): RateLimitResult {
  const key = `${scope}:${clientKey || 'unknown'}`;
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    evictExpired(now);
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return {
      allowed: true,
      limit: options.limit,
      remaining: Math.max(0, options.limit - 1),
      retryAfterSeconds: Math.ceil(options.windowMs / 1000)
    };
  }

  if (current.count >= options.limit) {
    return {
      allowed: false,
      limit: options.limit,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000))
    };
  }

  current.count += 1;
  return {
    allowed: true,
    limit: options.limit,
    remaining: options.limit - current.count,
    retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000))
  };
}

export function enforceRateLimit(
  scope: string,
  clientKey: string,
  options: RateLimitOptions
): Response | null {
  const result = checkRateLimit(scope, clientKey, options);
  if (result.allowed) return null;
  return errorResponse('Too many requests', 429, {
    'cache-control': 'no-store',
    'retry-after': String(result.retryAfterSeconds),
    'x-ratelimit-limit': String(result.limit),
    'x-ratelimit-remaining': '0'
  });
}

export function resetRateLimits(): void {
  buckets.clear();
}
