import { requireSession } from '../../../lib/session';
import { InboxView } from '../../../components/inbox-view';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const myActive = await prisma.conversation.findMany({
      where: {
        status: { in: ['pending', 'queued', 'active'] },
        participants: { some: { userId: s.userId, leftAt: null } },
      },
      include: {
        visitor: { select: { id: true, name: true, country: true, locale: true, intentScore: true } },
        channel: { select: { type: true, name: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 50,
    });

    const unassigned = await prisma.conversation.findMany({
      where: {
        status: { in: ['pending', 'queued'] },
        participants: { none: {} },
      },
      include: {
        visitor: { select: { id: true, name: true, country: true, locale: true, intentScore: true } },
        channel: { select: { type: true, name: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 50,
    });

    return {
      myActive: myActive.map(serialize),
      unassigned: unassigned.map(serialize),
    };
  });
  return <InboxView initial={data} />;
}

function serialize(c: {
  id: string;
  status: string;
  priority: string;
  language: string | null;
  intentScore: number;
  lastMessageAt: Date;
  rating: number | null;
  visitor: { id: string; name: string | null; country: string | null; locale: string | null; intentScore: number };
  channel: { type: string; name: string };
  messages: { contentPlain: string | null; direction: string; createdAt: Date }[];
}) {
  return {
    id: c.id,
    status: c.status,
    priority: c.priority,
    language: c.language,
    intentScore: c.intentScore,
    lastMessageAt: c.lastMessageAt.toISOString(),
    rating: c.rating,
    visitor: {
      id: c.visitor.id,
      name: c.visitor.name ?? '匿名访客',
      country: c.visitor.country,
      locale: c.visitor.locale,
      intentScore: c.visitor.intentScore,
    },
    channelType: c.channel.type,
    channelName: c.channel.name,
    lastMessage: c.messages[0]?.contentPlain ?? '',
    lastMessageDirection: c.messages[0]?.direction ?? '',
  };
}
