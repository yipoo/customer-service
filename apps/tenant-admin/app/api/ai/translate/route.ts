import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { AIGateway, translateText } from '@cs/shared-ai';
import { getSession } from '../../../../lib/session';
import { TranslateRequestSchema } from '@cs/shared-types';
import { rateLimit } from '@cs/shared-messaging';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const rl = await rateLimit('translate', s.userId, 60, 60);
  if (!rl.ok) return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED' } }, { status: 429 });

  const body = TranslateRequestSchema.parse(await req.json());
  const text = await translateText(prisma, gateway, s.organizationId, body.text, body.targetLang, {
    style: body.style,
    glossary: body.glossary,
    conversationId: body.conversationId,
  });
  return NextResponse.json({ ok: true, data: { text } });
}
