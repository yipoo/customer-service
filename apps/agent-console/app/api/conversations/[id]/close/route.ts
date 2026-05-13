import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant, appendAudit } from '@cs/shared-db';
import { getSession } from '../../../../../lib/session';

applyTenantIsolation(prisma);

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    await prisma.conversation.update({
      where: { id },
      data: { status: 'closed', closedAt: new Date(), resolvedAt: new Date() },
    });
    await appendAudit(prisma, {
      organizationId: s.organizationId,
      userId: s.userId,
      action: 'conversation.close',
      resourceType: 'conversation',
      resourceId: id,
    });
  });
  return NextResponse.json({ ok: true });
}
