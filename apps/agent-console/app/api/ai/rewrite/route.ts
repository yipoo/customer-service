import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { AIGateway } from '@cs/shared-ai';
import { getSession } from '../../../../lib/session';
import { rateLimit } from '@cs/shared-messaging';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({
  text: z.string().min(1).max(4000),
  mode: z.enum(['polish', 'shorten', 'soften', 'empathize', 'translate']).default('polish'),
  targetLang: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const body = Schema.parse(await req.json());
  const rl = await rateLimit('ai-rewrite', s.userId, 60, 60);
  if (!rl.ok) return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED' } }, { status: 429 });

  const res = await gateway.chat({
    organizationId: s.organizationId,
    module: 'rewrite',
    promptId: 'rewrite.v1',
    promptContext: { mode: body.mode },
    messages: [{ role: 'user', content: body.text }],
    maxTokens: 500,
    temperature: 0.5,
  });
  return NextResponse.json({ ok: true, data: { text: res.text } });
}
