import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, encryptField, hashForLookup } from '@cs/shared-db';
import { AIGateway, botReply } from '@cs/shared-ai';
import { sanitizePlainText } from '@cs/shared-messaging';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({
  platform: z.enum(['ios', 'android', 'rn', 'flutter']),
  userId: z.string().min(1),
  deviceId: z.string().optional(),
  email: z.string().email().optional(),
  name: z.string().max(200).optional(),
  text: z.string().min(1).max(20000),
  messageId: z.string().min(1),
});

/**
 * Unified inbound endpoint for all native App SDKs.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const body = Schema.parse(await req.json());
  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) return NextResponse.json({ ok: false }, { status: 404 });

  const channelType = `app_${body.platform}` as 'app_ios' | 'app_android' | 'app_rn' | 'app_flutter';
  let channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: channelType } });
  if (!channel) {
    channel = await prisma.channel.create({
      data: { organizationId: org.id, type: channelType, name: `${body.platform.toUpperCase()} App`, isActive: true },
    });
  }

  let visitor = await prisma.visitor.findFirst({ where: { organizationId: org.id, externalId: body.userId } });
  if (!visitor) {
    visitor = await prisma.visitor.create({
      data: {
        organizationId: org.id,
        externalId: body.userId,
        name: body.name,
        emailEncrypted: body.email ? encryptField(body.email) : undefined,
        emailHash: body.email ? hashForLookup(body.email) : undefined,
        deviceFingerprint: body.deviceId,
      },
    });
  }
  let conv = await prisma.conversation.findFirst({
    where: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: { in: ['pending', 'active'] } },
  });
  if (!conv) {
    conv = await prisma.conversation.create({
      data: { organizationId: org.id, visitorId: visitor.id, channelId: channel.id, status: 'pending', startedAt: new Date() },
    });
  }
  const text = sanitizePlainText(body.text);
  const lastSeq = await prisma.message.aggregate({ where: { conversationId: conv.id }, _max: { sequence: true } });
  await prisma.message.create({
    data: {
      organizationId: org.id, conversationId: conv.id, senderVisitorId: visitor.id,
      direction: 'inbound', type: 'text', contentPlain: text, clientMessageId: body.messageId,
      sequence: (lastSeq._max.sequence ?? 0n) + 1n,
    },
  });

  // Bot reply
  try {
    const r = await botReply(prisma, gateway, org.id, conv.id, [{ role: 'user', content: text }], { orgName: org.name });
    const seq2 = (lastSeq._max.sequence ?? 0n) + 2n;
    const botMsg = await prisma.message.create({
      data: { organizationId: org.id, conversationId: conv.id, direction: 'outbound', type: 'text', contentPlain: r.text, sequence: seq2, aiGenerated: true },
    });
    return NextResponse.json({ ok: true, data: { reply: r.text, replyId: botMsg.id, conversationId: conv.id } });
  } catch {
    return NextResponse.json({ ok: true, data: { conversationId: conv.id } });
  }
}
