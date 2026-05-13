import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { douyinAdapter } from '@cs/shared-channels';

applyTenantIsolation(prisma);

export async function POST(req: NextRequest, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const body = await req.json();
  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) return NextResponse.json({ ok: false }, { status: 404 });
  const channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: 'douyin', isActive: true } });
  if (!channel) return NextResponse.json({ ok: true });
  const normalized = await douyinAdapter.receive(body, { credentials: {} });
  if (!normalized) return NextResponse.json({ ok: true });
  let visitor = await prisma.visitor.findFirst({ where: { organizationId: org.id, externalId: normalized.externalUserId } });
  if (!visitor) {
    visitor = await prisma.visitor.create({ data: { organizationId: org.id, externalId: normalized.externalUserId, name: '抖音用户' } });
  }
  let conv = await prisma.conversation.findFirst({ where: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: { in: ['pending', 'active'] } } });
  if (!conv) {
    conv = await prisma.conversation.create({ data: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: 'pending', startedAt: new Date() } });
  }
  const lastSeq = await prisma.message.aggregate({ where: { conversationId: conv.id }, _max: { sequence: true } });
  await prisma.message.create({
    data: {
      organizationId: org.id, conversationId: conv.id, senderVisitorId: visitor.id,
      direction: 'inbound', type: 'text', contentPlain: normalized.text,
      sequence: (lastSeq._max.sequence ?? 0n) + 1n,
    },
  });
  return NextResponse.json({ ok: true });
}
