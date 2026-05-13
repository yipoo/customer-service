import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyAccessToken } from '@cs/shared-auth';
import type { AuthSession } from '@cs/shared-types';

export async function getSession(): Promise<AuthSession | null> {
  const c = await cookies();
  const token = c.get('cs_access')?.value;
  if (!token) return null;
  try {
    return await verifyAccessToken(token);
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<AuthSession> {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}

export async function requireAdmin(): Promise<AuthSession> {
  const s = await requireSession();
  if (!['owner', 'admin', 'manager', 'billing'].includes(s.role)) {
    redirect('/no-access');
  }
  return s;
}
