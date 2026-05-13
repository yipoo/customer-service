import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { jwtVerify, SignJWT } from 'jose';

const enc = new TextEncoder();
function secret() {
  return enc.encode(process.env.AUTH_JWT_SECRET || 'dev-only-jwt-secret-please-change-32chars');
}

export interface PlatformAdminSession {
  paId: string;
  email: string;
  name: string;
  role: string;
}

export async function sign(payload: PlatformAdminSession): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('cs-platform-admin')
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(secret());
}

export async function verify(token: string): Promise<PlatformAdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: 'cs-platform-admin' });
    return payload as unknown as PlatformAdminSession;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<PlatformAdminSession | null> {
  const c = await cookies();
  const t = c.get('cs_pa')?.value;
  if (!t) return null;
  return verify(t);
}

export async function requireSession(): Promise<PlatformAdminSession> {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}
