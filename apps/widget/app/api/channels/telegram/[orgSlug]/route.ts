import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { telegramAdapter } from '@cs/shared-channels';
import { AIGateway, botReply } from '@cs/shared-ai';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

export async function POST(req: NextRequest, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const body = await req.json();

  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) return NextResponse.json({ ok: false }, { status: 404 });

  const channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: 'telegram', isActive: true } });
  if (!channel) return NextResponse.json({ ok: false }, { status: 404 });

  const normalized = await telegramAdapter.receive(body, { credentials: {} });
  if (!normalized) return NextResponse.json({ ok: true });

  // ensure visitor
  let visitor = await prisma.visitor.findFirst({ where: { organizationId: org.id, externalId: normalized.externalUserId } });
  if (!visitor) {
    visitor = await prisma.visitor.create({
      data: { organizationId: org.id, externalId: normalized.externalUserId, name: normalized.name ?? 'Telegram User' },
    });
  }
  // ensure conv
  let conv = await prisma.conversation.findFirst({
    where: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: { in: ['pending', 'active'] } },
  });
  if (!conv) {
    conv = await prisma.conversation.create({
      data: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: 'pending', startedAt: new Date() },
    });
  }
  const lastSeq = await prisma.message.aggregate({ where: { conversationId: conv.id }, _max: { sequence: true } });
  const seq = (lastSeq._max.sequence ?? 0n) + 1n;
  await prisma.message.create({
    data: { organizationId: org.id, conversationId: conv.id, senderVisitorId: visitor.id, direction: 'inbound', type: 'text', contentPlain: normalized.text, sequence: seq },
  });

  // Bot reply
  const turns: { role: 'user' | 'assistant'; content: string }[] = [{ role: 'user', content: normalized.text ?? '' }];
  try {
    const r = await botReply(prisma, gateway, org.id, conv.id, turns, { orgName: org.name });
    const credentials = (channel.config as Record<string, string>) ?? {};
    await telegramAdapter.send({
      externalChannelId: channel.id,
      recipientId: normalized.externalConversationId ?? normalized.externalUserId,
      text: r.text,
      credentials,
    });
    const seq2 = seq + 1n;
    await prisma.message.create({
      data: { organizationId: org.id, conversationId: conv.id, direction: 'outbound', type: 'text', contentPlain: r.text, sequence: seq2, aiGenerated: true },
    });
  } catch {
    // ignore
  }

  return NextResponse.json({ ok: true });
}
