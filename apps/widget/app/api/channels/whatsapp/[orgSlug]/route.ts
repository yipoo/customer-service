import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { whatsappAdapter } from '@cs/shared-channels';
import { AIGateway, botReply } from '@cs/shared-ai';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

// Meta webhook verification (GET) + message handler (POST)
export async function GET(req: NextRequest, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const sp = req.nextUrl.searchParams;
  const mode = sp.get('hub.mode');
  const challenge = sp.get('hub.challenge') ?? '';
  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) return new NextResponse('not found', { status: 404 });
  const channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: 'whatsapp' } });
  const credentials = (channel?.config as Record<string, string>) ?? {};
  const ok = mode === 'subscribe' && (await whatsappAdapter.verifyWebhook!(
    { headers: {}, rawBody: '', query: Object.fromEntries(sp) },
    credentials,
  ));
  if (!ok) return new NextResponse('forbidden', { status: 403 });
  return new NextResponse(challenge);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const body = await req.json();
  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) return NextResponse.json({ ok: false }, { status: 404 });
  const channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: 'whatsapp', isActive: true } });
  if (!channel) return NextResponse.json({ ok: true });

  const normalized = await whatsappAdapter.receive(body, { credentials: {} });
  if (!normalized) return NextResponse.json({ ok: true });

  let visitor = await prisma.visitor.findFirst({ where: { organizationId: org.id, externalId: normalized.externalUserId } });
  if (!visitor) {
    visitor = await prisma.visitor.create({
      data: { organizationId: org.id, externalId: normalized.externalUserId, name: normalized.name ?? `WA-${normalized.externalUserId.slice(0, 6)}` },
    });
  }
  let conv = await prisma.conversation.findFirst({ where: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: { in: ['pending', 'active'] } } });
  if (!conv) {
    conv = await prisma.conversation.create({ data: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: 'pending', startedAt: new Date() } });
  }
  const lastSeq = await prisma.message.aggregate({ where: { conversationId: conv.id }, _max: { sequence: true } });
  const seq = (lastSeq._max.sequence ?? 0n) + 1n;
  await prisma.message.create({
    data: { organizationId: org.id, conversationId: conv.id, senderVisitorId: visitor.id, direction: 'inbound', type: 'text', contentPlain: normalized.text, sequence: seq },
  });

  // Async bot reply (don't block webhook response)
  try {
    const r = await botReply(prisma, gateway, org.id, conv.id, [{ role: 'user', content: normalized.text ?? '' }], { orgName: org.name });
    await whatsappAdapter.send({
      externalChannelId: channel.id,
      recipientId: normalized.externalUserId,
      text: r.text,
      credentials: (channel.config as Record<string, string>) ?? {},
    });
    await prisma.message.create({
      data: { organizationId: org.id, conversationId: conv.id, direction: 'outbound', type: 'text', contentPlain: r.text, sequence: seq + 1n, aiGenerated: true },
    });
  } catch {
    // ignore
  }
  return NextResponse.json({ ok: true });
}
