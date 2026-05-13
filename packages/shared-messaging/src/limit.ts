import { getPublisher } from './pubsub';

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: number;
}

const fallback = new Map<string, { count: number; expiresAt: number }>();

/**
 * Distributed sliding-window rate limit. Falls back to in-memory if Redis is down.
 * Returns ok=false when limit exceeded.
 */
export async function rateLimit(
  bucket: string,
  identifier: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> {
  const key = `rl:${bucket}:${identifier}`;
  const now = Date.now();
  try {
    const redis = getPublisher();
    const multi = redis.multi();
    multi.incr(key);
    multi.expire(key, windowSec);
    multi.ttl(key);
    const out = (await multi.exec()) as [Error | null, number | string][] | null;
    if (out) {
      const count = Number(out[0]![1] ?? 0);
      const ttl = Number(out[2]![1] ?? windowSec);
      return {
        ok: count <= limit,
        remaining: Math.max(0, limit - count),
        resetAt: now + ttl * 1000,
      };
    }
  } catch {
    // fall through
  }
  // In-memory fallback
  const entry = fallback.get(key);
  if (!entry || entry.expiresAt < now) {
    fallback.set(key, { count: 1, expiresAt: now + windowSec * 1000 });
    return { ok: true, remaining: limit - 1, resetAt: now + windowSec * 1000 };
  }
  entry.count++;
  return { ok: entry.count <= limit, remaining: Math.max(0, limit - entry.count), resetAt: entry.expiresAt };
}
