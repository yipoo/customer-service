import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { getSession } from '../../../../../lib/session';

applyTenantIsolation(prisma);

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });

  const messages = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const conv = await prisma.conversation.findFirst({ where: { id } });
    if (!conv) return null;
    // Auto-join as participant if first time opening
    await prisma.conversationParticipant.upsert({
      where: { conversationId_userId: { conversationId: id, userId: s.userId } },
      create: { conversationId: id, userId: s.userId, role: 'agent', isPrimary: true },
      update: { leftAt: null },
    });
    if (conv.status === 'pending' || conv.status === 'queued') {
      await prisma.conversation.update({ where: { id }, data: { status: 'active', firstResponseAt: conv.firstResponseAt ?? new Date() } });
    }
    return prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: { sender: { select: { name: true, avatarUrl: true } } },
    });
  });

  if (!messages) return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND' } }, { status: 404 });

  return NextResponse.json({
    ok: true,
    data: {
      messages: messages.map((m) => ({
        id: m.id,
        direction: m.direction,
        type: m.type,
        content: m.contentPlain ?? '',
        senderName: m.sender?.name,
        createdAt: m.createdAt.toISOString(),
        emotionDetected: m.emotionDetected,
        intentDetected: m.intentDetected,
        aiGenerated: m.aiGenerated,
      })),
    },
  });
}
