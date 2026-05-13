import argon2 from 'argon2';

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

/**
 * Strength estimation. Returns 0-100 score.
 */
export function passwordStrength(p: string): number {
  let score = 0;
  if (p.length >= 8) score += 20;
  if (p.length >= 12) score += 15;
  if (/[a-z]/.test(p)) score += 10;
  if (/[A-Z]/.test(p)) score += 15;
  if (/\d/.test(p)) score += 15;
  if (/[^a-zA-Z0-9]/.test(p)) score += 25;
  return Math.min(100, score);
}
