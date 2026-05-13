import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { AIGateway, humanizeResponse } from '@cs/shared-ai';
import { getSession } from '../../../../lib/session';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({ text: z.string().min(1).max(4000) });

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  const body = Schema.parse(await req.json());
  const result = await humanizeResponse(prisma, gateway, s.organizationId, body.text);
  return NextResponse.json({ ok: true, data: result });
}
