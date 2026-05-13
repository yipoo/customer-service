import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, encryptField, hashForLookup } from '@cs/shared-db';
import { emailAdapter } from '@cs/shared-channels';
import { z } from 'zod';

applyTenantIsolation(prisma);

const Schema = z.object({
  orgSlug: z.string(),
  messageId: z.string(),
  from: z.string().email(),
  fromName: z.string().optional(),
  to: z.string(),
  subject: z.string().max(500).optional(),
  text: z.string().max(50000).optional(),
  html: z.string().max(200000).optional(),
});

/**
 * Inbound email handler. Postmark/SES/SendGrid can forward parsed JSON here.
 */
export async function POST(req: NextRequest) {
  const body = Schema.parse(await req.json());
  const org = await prisma.organization.findUnique({ where: { slug: body.orgSlug } });
  if (!org) return NextResponse.json({ ok: false }, { status: 404 });
  const channel = await prisma.channel.findFirst({ where: { organizationId: org.id, type: 'email', isActive: true } });
  if (!channel) return NextResponse.json({ ok: false }, { status: 404 });

  const normalized = await emailAdapter.receive({ ...body, receivedAt: new Date().toISOString() }, { credentials: {} });
  if (!normalized) return NextResponse.json({ ok: true });

  // Find or create visitor by email
  const emailHash = hashForLookup(body.from);
  let visitor = await prisma.visitor.findFirst({ where: { organizationId: org.id, emailHash } });
  if (!visitor) {
    visitor = await prisma.visitor.create({
      data: {
        organizationId: org.id,
        emailHash,
        emailEncrypted: encryptField(body.from),
        externalId: `email:${emailHash.slice(0, 16)}`,
        name: body.fromName ?? body.from.split('@')[0],
      },
    });
  }
  // New email = new conversation thread
  const conv = await prisma.conversation.create({
    data: {
      organizationId: org.id,
      visitorId: visitor.id,
      channelId: channel.id,
      status: 'pending',
      subject: body.subject,
      startedAt: new Date(),
    },
  });
  await prisma.message.create({
    data: {
      organizationId: org.id,
      conversationId: conv.id,
      senderVisitorId: visitor.id,
      direction: 'inbound',
      type: 'text',
      contentPlain: normalized.text,
      sequence: 1n,
    },
  });
  return NextResponse.json({ ok: true, data: { conversationId: conv.id } });
}
