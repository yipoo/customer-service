import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { wechatAdapter, buildWechatReplyXml } from '@cs/shared-channels';
import { AIGateway, botReply } from '@cs/shared-ai';
import { Channels, publish } from '@cs/shared-messaging';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

export async function GET(req: NextRequest, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { searchParams } = req.nextUrl;
  const signature = searchParams.get('signature') ?? '';
  const timestamp = searchParams.get('timestamp') ?? '';
  const nonce = searchParams.get('nonce') ?? '';
  const echostr = searchParams.get('echostr') ?? '';

  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) return new NextResponse('not found', { status: 404 });

  const channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: 'wechat_official' } });
  if (!channel) return new NextResponse('channel not configured', { status: 404 });

  const config = (channel.config as Record<string, string>) ?? {};
  const credentials = { token: config['token'] ?? '', signature, timestamp, nonce };

  const valid = await wechatAdapter.verifyWebhook!(
    { headers: {}, rawBody: '', query: { signature, timestamp, nonce } },
    credentials,
  );
  if (!valid) return new NextResponse('forbidden', { status: 403 });
  return new NextResponse(echostr);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const xml = await req.text();

  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) return new NextResponse('not found', { status: 404 });

  const channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: 'wechat_official' } });
  if (!channel) return new NextResponse('channel not configured', { status: 404 });

  const normalized = await wechatAdapter.receive(xml, { credentials: {} });
  if (!normalized) return new NextResponse('');

  // find or create visitor by openid
  let visitor = await prisma.visitor.findFirst({
    where: { organizationId: org.id, externalId: normalized.externalUserId },
  });
  if (!visitor) {
    visitor = await prisma.visitor.create({
      data: { organizationId: org.id, externalId: normalized.externalUserId, name: `微信用户-${normalized.externalUserId.slice(0, 8)}` },
    });
  }

  // find or create active conversation
  let conv = await prisma.conversation.findFirst({
    where: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: { in: ['pending', 'active'] } },
  });
  if (!conv) {
    conv = await prisma.conversation.create({
      data: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: 'pending', startedAt: new Date() },
    });
  }

  // persist inbound message
  const lastSeq = await prisma.message.aggregate({ where: { conversationId: conv.id }, _max: { sequence: true } });
  const seq = (lastSeq._max.sequence ?? 0n) + 1n;
  await prisma.message.create({
    data: {
      organizationId: org.id,
      conversationId: conv.id,
      senderVisitorId: visitor.id,
      direction: 'inbound',
      type: 'text',
      contentPlain: normalized.text,
      sequence: seq,
    },
  });
  await prisma.conversation.update({ where: { id: conv.id }, data: { lastMessageAt: new Date(), messageCount: { increment: 1 } } });

  // Bot reply synchronously (WeChat needs reply in 5s)
  const turns: { role: 'user' | 'assistant'; content: string }[] = [{ role: 'user', content: normalized.text ?? '' }];
  let botText = '';
  try {
    const r = await botReply(prisma, gateway, org.id, conv.id, turns, { orgName: org.name });
    botText = r.text;
  } catch {
    botText = '收到，正在为您处理。';
  }

  const seq2 = seq + 1n;
  const botMsg = await prisma.message.create({
    data: { organizationId: org.id, conversationId: conv.id, direction: 'outbound', type: 'text', contentPlain: botText, sequence: seq2, aiGenerated: true },
  });
  await publish(Channels.conversation(conv.id), {
    type: 'message:new',
    payload: {
      id: botMsg.id,
      conversationId: conv.id,
      organizationId: org.id,
      direction: 'outbound',
      type: 'text',
      content: botText,
      sequence: Number(seq2),
      aiGenerated: true,
      createdAt: botMsg.createdAt.toISOString(),
    },
    ts: Date.now(),
  });

  // Build WeChat XML response
  const m = JSON.parse(JSON.stringify(normalized.raw)) as { xml?: { ToUserName?: string; FromUserName?: string } };
  const from = m.xml?.ToUserName ?? '';
  const to = m.xml?.FromUserName ?? normalized.externalUserId;
  const responseXml = buildWechatReplyXml(to, from, botText);
  return new NextResponse(responseXml, { headers: { 'content-type': 'application/xml' } });
}
