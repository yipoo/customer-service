import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { z } from 'zod';

applyTenantIsolation(prisma);

const Schema = z.object({
  orgSlug: z.string(),
  visitorId: z.string(),
  eventType: z.string().max(80),
  eventData: z.record(z.unknown()).optional(),
  pageUrl: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const body = Schema.parse(await req.json());
  const org = await prisma.organization.findUnique({ where: { slug: body.orgSlug } });
  if (!org) return NextResponse.json({ ok: false }, { status: 404 });

  const v = await prisma.visitor.findFirst({
    where: { organizationId: org.id, externalId: body.visitorId },
  });
  if (!v) return NextResponse.json({ ok: false }, { status: 404 });

  await prisma.visitorJourney.create({
    data: {
      organizationId: org.id,
      visitorId: v.id,
      eventType: body.eventType,
      eventData: (body.eventData ?? {}) as never,
      pageUrl: body.pageUrl,
    },
  });
  return NextResponse.json({ ok: true });
}
