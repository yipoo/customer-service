import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { AIGateway, botReply, detectIntent, detectEmotion, computeIntentScore } from '@cs/shared-ai';
import { sanitizePlainText, detectPromptInjection, Channels, publish, rateLimit } from '@cs/shared-messaging';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({
  conversationId: z.string().uuid(),
  orgSlug: z.string(),
  visitorId: z.string(),
  text: z.string().min(1).max(20000),
  clientMessageId: z.string().max(64).optional(),
});

export async function POST(req: NextRequest) {
  const body = Schema.parse(await req.json());
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

  const rl = await rateLimit('visitor-msg', `${body.visitorId}:${ip}`, 30, 60);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED', message: '消息发送过于频繁' } }, { status: 429 });
  }

  const text = sanitizePlainText(body.text);
  if (detectPromptInjection(text)) {
    // log but don't reject — flag for ops
    console.warn('[widget] prompt injection probe from', body.visitorId, text.slice(0, 80));
  }

  const org = await prisma.organization.findUnique({ where: { slug: body.orgSlug } });
  if (!org) return NextResponse.json({ ok: false, error: { code: 'ORG_NOT_FOUND' } }, { status: 404 });

  const conv = await prisma.conversation.findFirst({ where: { id: body.conversationId, organizationId: org.id } });
  if (!conv) return NextResponse.json({ ok: false, error: { code: 'CONV_NOT_FOUND' } }, { status: 404 });

  const visitor = await prisma.visitor.findFirst({ where: { id: conv.visitorId } });

  // 1. Persist inbound message (idempotent by clientMessageId)
  let inboundMsg = body.clientMessageId
    ? await prisma.message.findFirst({ where: { conversationId: conv.id, clientMessageId: body.clientMessageId } })
    : null;
  if (!inboundMsg) {
    const lastSeq = await prisma.message.aggregate({ where: { conversationId: conv.id }, _max: { sequence: true } });
    const seq = (lastSeq._max.sequence ?? 0n) + 1n;
    inboundMsg = await prisma.message.create({
      data: {
        organizationId: org.id,
        conversationId: conv.id,
        senderVisitorId: visitor?.id,
        direction: 'inbound',
        type: 'text',
        contentPlain: text,
        clientMessageId: body.clientMessageId,
        sequence: seq,
      },
    });
    await prisma.conversation.update({
      where: { id: conv.id },
      data: { lastMessageAt: new Date(), messageCount: { increment: 1 } },
    });
  }

  // 2. Async: detect intent, emotion, intent score
  const [intent, emotion] = await Promise.all([
    detectIntent(prisma, gateway, org.id, text).catch(() => null),
    detectEmotion(prisma, gateway, org.id, text).catch(() => null),
  ]);

  // Update visitor intent score
  if (visitor) {
    const newScore = computeIntentScore({
      conversation: {
        positiveSentiment: emotion?.emotion === 'happy' || emotion?.emotion === 'excited',
        decisionMaking: intent?.intent === '价格' || intent?.intent === '咨询产品',
      },
      profile: { isVip: visitor.isVip },
    });
    await prisma.visitor.update({
      where: { id: visitor.id },
      data: { intentScore: Math.max(visitor.intentScore, newScore) },
    });
    await prisma.conversation.update({
      where: { id: conv.id },
      data: { intentScore: newScore, emotionLatest: emotion?.emotion },
    });
  }

  // 3. Bot reply if conversation is in pending and no agent assigned yet
  const isAssigned = await prisma.conversationParticipant.findFirst({
    where: { conversationId: conv.id, leftAt: null },
  });

  if (!isAssigned) {
    const history = await prisma.message.findMany({
      where: { conversationId: conv.id },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });
    const turns = history.map((m) => ({
      role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const),
      content: m.contentPlain ?? '',
    }));

    let botText: string;
    try {
      const r = await botReply(prisma, gateway, org.id, conv.id, turns, {
        agentName: '小爱',
        orgName: org.name,
        tone: '友好',
      });
      botText = r.text;
    } catch (e) {
      botText = '抱歉，我暂时没法办，让我帮您转给真人同事，请稍等。';
    }

    const lastSeq = await prisma.message.aggregate({ where: { conversationId: conv.id }, _max: { sequence: true } });
    const seq = (lastSeq._max.sequence ?? 0n) + 1n;
    const botMsg = await prisma.message.create({
      data: {
        organizationId: org.id,
        conversationId: conv.id,
        direction: 'outbound',
        type: 'text',
        contentPlain: botText,
        sequence: seq,
        aiGenerated: true,
      },
    });
    await prisma.conversation.update({
      where: { id: conv.id },
      data: { lastMessageAt: new Date(), messageCount: { increment: 1 }, aiHandled: true, status: 'active' },
    });

    // Publish bot reply
    await publish(Channels.conversation(conv.id), {
      type: 'message:new',
      payload: {
        id: botMsg.id,
        conversationId: conv.id,
        organizationId: org.id,
        direction: 'outbound',
        type: 'text',
        content: botText,
        sequence: Number(seq),
        aiGenerated: true,
        emotionDetected: emotion?.emotion,
        intentDetected: intent?.intent,
        createdAt: botMsg.createdAt.toISOString(),
      },
      ts: Date.now(),
    });
  }

  return NextResponse.json({ ok: true, data: { id: inboundMsg.id } });
}
