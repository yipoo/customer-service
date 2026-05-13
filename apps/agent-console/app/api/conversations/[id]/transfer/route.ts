import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant, appendAudit } from '@cs/shared-db';
import { getSession } from '../../../../../lib/session';
import { z } from 'zod';

applyTenantIsolation(prisma);

const Schema = z.object({
  targetUserId: z.string().uuid().optional(),
  targetSkillGroupId: z.string().uuid().optional(),
  note: z.string().max(500).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const body = Schema.parse(await req.json());

  await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    if (body.targetUserId) {
      await prisma.conversationParticipant.upsert({
        where: { conversationId_userId: { conversationId: id, userId: body.targetUserId } },
        create: { conversationId: id, userId: body.targetUserId, role: 'agent', isPrimary: true },
        update: { leftAt: null, isPrimary: true },
      });
      await prisma.conversationParticipant.updateMany({
        where: { conversationId: id, userId: { not: body.targetUserId } },
        data: { isPrimary: false, leftAt: new Date() },
      });
    }
    if (body.targetSkillGroupId) {
      await prisma.conversation.update({ where: { id }, data: { skillGroupId: body.targetSkillGroupId, handoffCount: { increment: 1 } } });
    }
    await appendAudit(prisma, {
      organizationId: s.organizationId,
      userId: s.userId,
      action: 'conversation.transfer',
      resourceType: 'conversation',
      resourceId: id,
      metadata: { ...body },
    });
  });

  return NextResponse.json({ ok: true });
}
