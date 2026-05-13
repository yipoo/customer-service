import { NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { getSession } from '../../../../lib/session';

applyTenantIsolation(prisma);

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const list = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.user.findMany({
      where: { deletedAt: null, status: { not: 'disabled' } },
      select: { id: true, name: true, role: true, status: true, avatarUrl: true },
      orderBy: { name: 'asc' },
    }),
  );
  return NextResponse.json({ ok: true, data: list });
}
