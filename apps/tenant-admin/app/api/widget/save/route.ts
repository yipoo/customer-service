import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant, appendAudit } from '@cs/shared-db';
import { getSession } from '../../../../lib/session';
import { z } from 'zod';

applyTenantIsolation(prisma);

const Schema = z.object({
  channelId: z.string().uuid(),
  config: z.record(z.unknown()),
});

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  if (!['owner', 'admin', 'manager'].includes(s.role)) {
    return NextResponse.json({ ok: false, error: { code: 'FORBIDDEN' } }, { status: 403 });
  }
  const body = Schema.parse(await req.json());
  await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const before = await prisma.channel.findFirst({ where: { id: body.channelId } });
    await prisma.channel.update({ where: { id: body.channelId }, data: { config: body.config as never } });
    await appendAudit(prisma, {
      organizationId: s.organizationId,
      userId: s.userId,
      action: 'widget.config.update',
      resourceType: 'channel',
      resourceId: body.channelId,
      before: before?.config,
      after: body.config,
    });
  });
  return NextResponse.json({ ok: true });
}
