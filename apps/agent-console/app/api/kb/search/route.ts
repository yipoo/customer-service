import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { AIGateway, searchKb } from '@cs/shared-ai';
import { getSession } from '../../../../lib/session';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({
  q: z.string().min(1).max(500),
  topK: z.number().int().min(1).max(20).default(5),
  conversationId: z.string().uuid().optional(),
});

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const body = Schema.parse(await req.json());

  let hits: { articleId: string; title?: string; text: string; score: number }[] = [];
  try {
    hits = await searchKb(prisma, gateway, s.organizationId, body.q, body.topK);
  } catch {
    // fallback to ILIKE
    const rows = await prisma.kBArticle.findMany({
      where: { organizationId: s.organizationId, OR: [{ title: { contains: body.q, mode: 'insensitive' } }, { content: { contains: body.q, mode: 'insensitive' } }] },
      take: body.topK,
    });
    hits = rows.map((r) => ({ articleId: r.id, title: r.title, text: r.content.slice(0, 500), score: 0.5 }));
  }
  return NextResponse.json({ ok: true, data: { hits } });
}
