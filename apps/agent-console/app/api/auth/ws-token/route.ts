import { NextResponse } from 'next/server';
import { signAccessToken } from '@cs/shared-auth';
import { getSession } from '../../../../lib/session';

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const token = await signAccessToken({
    userId: s.userId,
    organizationId: s.organizationId,
    email: s.email,
    name: s.name,
    role: s.role,
  });
  return NextResponse.json({ ok: true, data: { token } });
}
