import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, encryptField, hashForLookup } from '@cs/shared-db';
import { sanitizePlainText, rateLimit } from '@cs/shared-messaging';
import { z } from 'zod';

applyTenantIsolation(prisma);

const Schema = z.object({
  orgSlug: z.string().min(1),
  visitorId: z.string().min(1),
  name: z.string().min(1).max(200),
  contact: z.string().min(1).max(200),
  message: z.string().min(1).max(2000),
});

export async function POST(req: NextRequest) {
  const body = Schema.parse(await req.json());
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const rl = await rateLimit('offline-msg', `${body.visitorId}:${ip}`, 5, 600);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED' } }, { status: 429 });
  }

  const org = await prisma.organization.findUnique({ where: { slug: body.orgSlug } });
  if (!org) return NextResponse.json({ ok: false, error: { code: 'ORG_NOT_FOUND' } }, { status: 404 });

  const isEmail = body.contact.includes('@');
  const contactHash = hashForLookup(body.contact);

  // Get or create visitor
  let visitor = await prisma.visitor.findFirst({
    where: { organizationId: org.id, externalId: body.visitorId },
  });
  if (!visitor) {
    visitor = await prisma.visitor.create({
      data: {
        organizationId: org.id,
        externalId: body.visitorId,
        name: sanitizePlainText(body.name),
        emailEncrypted: isEmail ? encryptField(body.contact) : undefined,
        emailHash: isEmail ? contactHash : undefined,
        phoneEncrypted: !isEmail ? encryptField(body.contact) : undefined,
        phoneHash: !isEmail ? contactHash : undefined,
      },
    });
  }

  // Create a work order
  const ymPrefix = `WO${new Date().toISOString().slice(0, 7).replace('-', '')}`;
  const wo = await prisma.workOrder.create({
    data: {
      organizationId: org.id,
      number: `${ymPrefix}-${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`,
      title: '离线留言',
      description: sanitizePlainText(body.message),
      priority: 'normal',
      customAttrs: { visitorName: body.name, contact: body.contact } as never,
    },
  });

  return NextResponse.json({ ok: true, data: { workOrderId: wo.id } });
}
