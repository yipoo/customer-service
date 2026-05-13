import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { verifyRefreshToken, signAccessToken } from '@cs/shared-auth';

applyTenantIsolation(prisma);

export async function POST(req: NextRequest) {
  const refresh = req.cookies.get('cs_refresh')?.value;
  if (!refresh) return NextResponse.json({ ok: false, error: { code: 'NO_REFRESH' } }, { status: 401 });
  try {
    const claims = await verifyRefreshToken(refresh);
    const user = await withTenant({ organizationId: '', isPlatformAdmin: true }, () =>
      prisma.user.findFirst({ where: { id: claims.sub, deletedAt: null } }),
    );
    if (!user) return NextResponse.json({ ok: false, error: { code: 'USER_NOT_FOUND' } }, { status: 401 });
    const access = await signAccessToken({
      userId: user.id,
      organizationId: user.organizationId,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    const res = NextResponse.json({ ok: true });
    res.cookies.set('cs_access', access, { httpOnly: true, sameSite: 'lax', maxAge: 60 * 15, path: '/' });
    return res;
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_REFRESH' } }, { status: 401 });
  }
}
