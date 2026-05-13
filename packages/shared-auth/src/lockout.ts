interface LockEntry {
  count: number;
  firstAttempt: number;
  lockedUntil: number;
}

const store = new Map<string, LockEntry>();
const MAX_FAILED = Number(process.env.RATE_LIMIT_LOGIN ?? 5);
const WINDOW_SEC = Number(process.env.RATE_LIMIT_WINDOW ?? 900);

/**
 * Record a failed login. Returns `locked: true` once threshold exceeded.
 */
export function recordFailedLogin(key: string): { locked: boolean; lockedUntil: number; attempts: number } {
  const now = Date.now();
  const entry = store.get(key) ?? { count: 0, firstAttempt: now, lockedUntil: 0 };
  if (now < entry.lockedUntil) {
    return { locked: true, lockedUntil: entry.lockedUntil, attempts: entry.count };
  }
  if (now - entry.firstAttempt > WINDOW_SEC * 1000) {
    entry.count = 0;
    entry.firstAttempt = now;
  }
  entry.count += 1;
  if (entry.count >= MAX_FAILED) {
    entry.lockedUntil = now + WINDOW_SEC * 1000;
  }
  store.set(key, entry);
  return {
    locked: entry.count >= MAX_FAILED,
    lockedUntil: entry.lockedUntil,
    attempts: entry.count,
  };
}

export function clearFailedLogin(key: string): void {
  store.delete(key);
}

export function isLocked(key: string): { locked: boolean; lockedUntil: number } {
  const entry = store.get(key);
  if (!entry) return { locked: false, lockedUntil: 0 };
  if (Date.now() < entry.lockedUntil) {
    return { locked: true, lockedUntil: entry.lockedUntil };
  }
  return { locked: false, lockedUntil: 0 };
}
