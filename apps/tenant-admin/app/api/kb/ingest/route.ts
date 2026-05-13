import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { AIGateway, ingestArticle } from '@cs/shared-ai';
import { getSession } from '../../../../lib/session';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({ articleId: z.string().uuid().optional(), all: z.boolean().optional() });

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  if (!['owner', 'admin'].includes(s.role)) return NextResponse.json({ ok: false, error: { code: 'FORBIDDEN' } }, { status: 403 });
  const body = Schema.parse(await req.json());
  let total = 0;
  let ingested = 0;
  await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const articles = body.all
      ? await prisma.kBArticle.findMany({ where: { status: 'published' } })
      : body.articleId
      ? [await prisma.kBArticle.findFirst({ where: { id: body.articleId } })].filter((a) => a !== null) as Awaited<ReturnType<typeof prisma.kBArticle.findMany>>
      : [];
    total = articles.length;
    for (const a of articles) {
      const chunks = await ingestArticle(prisma, gateway, s.organizationId, a.id, a.content);
      ingested += chunks;
    }
  });
  return NextResponse.json({ ok: true, data: { articles: total, chunks: ingested } });
}
