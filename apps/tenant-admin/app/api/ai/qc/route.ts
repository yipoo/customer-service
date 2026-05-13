import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { AIGateway, autoQc } from '@cs/shared-ai';
import { getSession } from '../../../../lib/session';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({ conversationId: z.string().uuid() });

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  if (!['owner', 'admin', 'manager', 'qc'].includes(s.role)) {
    return NextResponse.json({ ok: false, error: { code: 'FORBIDDEN' } }, { status: 403 });
  }
  const body = Schema.parse(await req.json());
  const result = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const msgs = await prisma.message.findMany({ where: { conversationId: body.conversationId }, orderBy: { createdAt: 'asc' }, take: 50 });
    const turns = msgs.map((m) => ({ role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const), content: m.contentPlain ?? '' }));
    const qc = await autoQc(prisma, gateway, s.organizationId, body.conversationId, turns);
    await prisma.conversation.update({
      where: { id: body.conversationId },
      data: { qcScore: qc.score, qcDetails: qc as never },
    });
    return qc;
  });
  return NextResponse.json({ ok: true, data: result });
}
