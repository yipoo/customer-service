import { SignJWT, jwtVerify } from 'jose';
import type { AuthSession } from '@cs/shared-types';

const enc = new TextEncoder();

function getSecret(): Uint8Array {
  return enc.encode(process.env.AUTH_JWT_SECRET || 'dev-only-jwt-secret-please-change-32chars');
}

function getRefreshSecret(): Uint8Array {
  return enc.encode(process.env.AUTH_REFRESH_SECRET || 'dev-only-refresh-secret-please-change-32chars');
}

export interface JWTClaims extends AuthSession {
  iat?: number;
  jti?: string;
}

export async function signAccessToken(payload: Omit<AuthSession, 'exp'>): Promise<string> {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('cs-platform')
    .setExpirationTime('15m')
    .setJti(crypto.randomUUID())
    .sign(getSecret());
  return token;
}

export async function signRefreshToken(userId: string, fingerprint?: string): Promise<string> {
  const token = await new SignJWT({ sub: userId, fp: fingerprint ?? '' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('cs-platform-refresh')
    .setExpirationTime('7d')
    .setJti(crypto.randomUUID())
    .sign(getRefreshSecret());
  return token;
}

export async function verifyAccessToken(token: string): Promise<AuthSession> {
  const { payload } = await jwtVerify(token, getSecret(), { issuer: 'cs-platform' });
  return payload as unknown as AuthSession;
}

export async function verifyRefreshToken(token: string): Promise<{ sub: string; fp?: string }> {
  const { payload } = await jwtVerify(token, getRefreshSecret(), { issuer: 'cs-platform-refresh' });
  return payload as { sub: string; fp?: string };
}
