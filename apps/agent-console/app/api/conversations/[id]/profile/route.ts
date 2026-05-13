import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { getSession } from '../../../../../lib/session';

applyTenantIsolation(prisma);

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });

  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const conv = await prisma.conversation.findFirst({
      where: { id },
      include: {
        visitor: {
          include: {
            tags: { include: { tag: true } },
            journeys: { orderBy: { occurredAt: 'desc' }, take: 20 },
          },
        },
      },
    });
    if (!conv) return null;
    return {
      tags: conv.visitor.tags.map((t) => t.tag.name),
      orders: 0,
      totalSpent: Number(conv.visitor.totalSpent),
      recentJourneys: conv.visitor.journeys.map((j) => ({
        eventType: j.eventType,
        pageUrl: j.pageUrl,
        occurredAt: j.occurredAt.toISOString(),
      })),
    };
  });

  if (!data) return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND' } }, { status: 404 });
  return NextResponse.json({ ok: true, data });
}
