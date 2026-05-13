import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, appendAudit, withTenant } from '@cs/shared-db';
import { hashPassword } from '@cs/shared-auth';
import { InviteUserSchema } from '@cs/shared-types';
import { getSession } from '../../../../lib/session';

applyTenantIsolation(prisma);

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  if (!['owner', 'admin'].includes(s.role)) {
    return NextResponse.json({ ok: false, error: { code: 'FORBIDDEN', message: '需要管理员权限' } }, { status: 403 });
  }
  let body;
  try {
    body = InviteUserSchema.parse(await req.json());
  } catch (e) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_INPUT', message: (e as Error).message } }, { status: 400 });
  }

  // Generate temp password
  const tempPassword = Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6).toUpperCase();
  const hash = await hashPassword(tempPassword);

  try {
    const user = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
      prisma.user.create({
        data: {
          organizationId: s.organizationId,
          email: body.email,
          name: body.name,
          role: body.role,
          passwordHash: hash,
          invitedAt: new Date(),
          invitedBy: s.userId,
        },
      }),
    );

    if (body.skillGroupIds?.length) {
      await prisma.agentSkillGroup.createMany({
        data: body.skillGroupIds.map((g) => ({ userId: user.id, skillGroupId: g })),
        skipDuplicates: true,
      });
    }

    await appendAudit(prisma, {
      organizationId: s.organizationId,
      userId: s.userId,
      action: 'team.invite',
      resourceType: 'user',
      resourceId: user.id,
      after: { email: body.email, role: body.role },
      ipAddress: req.headers.get('x-forwarded-for') ?? undefined,
    });
    return NextResponse.json({ ok: true, data: { id: user.id, tempPassword } });
  } catch (e) {
    return NextResponse.json({ ok: false, error: { code: 'CREATE_FAILED', message: (e as Error).message } }, { status: 400 });
  }
}
