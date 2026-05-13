import { verifyAccessToken } from './jwt';
import type { AuthSession } from '@cs/shared-types';

/**
 * Extract auth session from a Bearer token. Returns null if invalid.
 */
export async function authFromHeader(authorization?: string | null): Promise<AuthSession | null> {
  if (!authorization || !authorization.toLowerCase().startsWith('bearer ')) return null;
  const token = authorization.slice(7).trim();
  if (!token) return null;
  try {
    return await verifyAccessToken(token);
  } catch {
    return null;
  }
}

/**
 * Helper for Next.js route handlers.
 */
export async function authFromRequest(req: Request): Promise<AuthSession | null> {
  const h = req.headers.get('authorization');
  if (h) return authFromHeader(h);
  const cookie = req.headers.get('cookie');
  if (!cookie) return null;
  const m = cookie.match(/cs_access=([^;]+)/);
  if (!m || !m[1]) return null;
  try {
    return await verifyAccessToken(decodeURIComponent(m[1]));
  } catch {
    return null;
  }
}
