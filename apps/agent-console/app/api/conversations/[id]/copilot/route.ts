import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { AIGateway, copilotSuggest } from '@cs/shared-ai';
import { getSession } from '../../../../../lib/session';
import { rateLimit } from '@cs/shared-messaging';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });

  const rl = await rateLimit('copilot', s.userId, 30, 60);
  if (!rl.ok) return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED' } }, { status: 429 });

  const suggestions = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const messages = await prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });
    const turns = messages.map((m) => ({
      role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const),
      content: m.contentPlain ?? '',
    }));
    return copilotSuggest(prisma, gateway, s.organizationId, id, turns, { count: 3 });
  });
  return NextResponse.json({ ok: true, data: { suggestions } });
}
