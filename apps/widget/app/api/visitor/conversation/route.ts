import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant, encryptField } from '@cs/shared-db';
import { z } from 'zod';

applyTenantIsolation(prisma);

const Schema = z.object({
  orgSlug: z.string().min(1).max(100),
  visitorId: z.string().min(1).max(120),
  pageUrl: z.string().max(2000).optional(),
  email: z.string().email().optional(),
  name: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  let body: z.infer<typeof Schema>;
  try {
    body = Schema.parse(await req.json());
  } catch (e) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_INPUT', message: (e as Error).message } }, { status: 400 });
  }

  const org = await prisma.organization.findUnique({ where: { slug: body.orgSlug } });
  if (!org || org.status === 'suspended' || org.status === 'deleted') {
    return NextResponse.json({ ok: false, error: { code: 'ORG_NOT_FOUND', message: '租户不可用' } }, { status: 404 });
  }

  // Get or create visitor
  let visitor = await prisma.visitor.findFirst({
    where: { organizationId: org.id, externalId: body.visitorId },
  });
  if (!visitor) {
    visitor = await prisma.visitor.create({
      data: {
        organizationId: org.id,
        externalId: body.visitorId,
        name: body.name,
        emailEncrypted: body.email ? encryptField(body.email) : undefined,
        fromUrl: body.pageUrl,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
  } else {
    await prisma.visitor.update({
      where: { id: visitor.id },
      data: { lastSeenAt: new Date() },
    });
  }

  // Find or create channel
  let channel = await prisma.channel.findFirst({
    where: { organizationId: org.id, type: 'web_widget', isActive: true },
  });
  if (!channel) {
    channel = await prisma.channel.create({
      data: { organizationId: org.id, type: 'web_widget', name: '官网 Widget', isActive: true },
    });
  }

  // Find existing active conversation (last 24h) or create new
  let conv = await prisma.conversation.findFirst({
    where: {
      organizationId: org.id,
      visitorId: visitor.id,
      channelId: channel.id,
      status: { in: ['pending', 'queued', 'active'] },
    },
    orderBy: { lastMessageAt: 'desc' },
  });

  if (!conv) {
    conv = await prisma.conversation.create({
      data: {
        organizationId: org.id,
        channelId: channel.id,
        visitorId: visitor.id,
        status: 'pending',
        startedAt: new Date(),
        lastMessageAt: new Date(),
      },
    });
  }

  // history
  const history = await prisma.message.findMany({
    where: { conversationId: conv.id },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });

  const config = (channel.config as { welcomeText?: string } | null) ?? {};

  return NextResponse.json({
    ok: true,
    data: {
      conversationId: conv.id,
      visitorPersistedId: visitor.id,
      welcome: config.welcomeText ?? '您好！需要帮助吗？',
      orgName: org.name,
      agentName: '小爱',
      history: history.map((m) => ({
        id: m.id,
        direction: m.direction,
        content: m.contentPlain ?? '',
        ts: m.createdAt.toISOString(),
        status: 'delivered',
      })),
    },
  });
}
