import { NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { getSession } from '../../../../lib/session';

applyTenantIsolation(prisma);

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const myActive = await prisma.conversation.findMany({
      where: { status: { in: ['pending', 'queued', 'active'] }, participants: { some: { userId: s.userId, leftAt: null } } },
      include: { visitor: { select: { id: true, name: true, country: true, locale: true, intentScore: true } }, channel: { select: { type: true, name: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { lastMessageAt: 'desc' },
      take: 50,
    });
    const unassigned = await prisma.conversation.findMany({
      where: { status: { in: ['pending', 'queued'] }, participants: { none: {} } },
      include: { visitor: { select: { id: true, name: true, country: true, locale: true, intentScore: true } }, channel: { select: { type: true, name: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { lastMessageAt: 'desc' },
      take: 50,
    });
    const map = (list: typeof myActive) => list.map((c) => ({
      id: c.id, status: c.status, priority: c.priority, language: c.language, intentScore: c.intentScore,
      lastMessageAt: c.lastMessageAt.toISOString(), rating: c.rating,
      visitor: { id: c.visitor.id, name: c.visitor.name ?? '匿名访客', country: c.visitor.country, locale: c.visitor.locale, intentScore: c.visitor.intentScore },
      channelType: c.channel.type, channelName: c.channel.name,
      lastMessage: c.messages[0]?.contentPlain ?? '', lastMessageDirection: c.messages[0]?.direction ?? '',
    }));
    return { myActive: map(myActive), unassigned: map(unassigned) };
  });
  return NextResponse.json({ ok: true, data });
}
