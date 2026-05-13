import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation } from '@cs/shared-db';
import { AIGateway, nlToSql } from '@cs/shared-ai';
import { getSession } from '../../../lib/session';
import { rateLimit } from '@cs/shared-messaging';
import { z } from 'zod';

applyTenantIsolation(prisma);
const gateway = new AIGateway(prisma);

const Schema = z.object({ question: z.string().min(1).max(500) });

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  if (!['owner', 'admin', 'manager'].includes(s.role)) {
    return NextResponse.json({ ok: false, error: { code: 'FORBIDDEN' } }, { status: 403 });
  }
  const rl = await rateLimit('nl2sql', s.userId, 10, 60);
  if (!rl.ok) return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED' } }, { status: 429 });

  const body = Schema.parse(await req.json());
  const result = await nlToSql(prisma, gateway, s.organizationId, body.question);
  return NextResponse.json({
    ok: true,
    data: {
      sql: result.sql,
      explanation: result.explanation,
      rows: serializeRows(result.rows),
      viz: result.viz,
    },
  });
}

function serializeRows(rows: unknown[]): unknown[] {
  return rows.map((r) => {
    if (r && typeof r === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r)) {
        out[k] = typeof v === 'bigint' ? Number(v) : v instanceof Date ? v.toISOString() : v;
      }
      return out;
    }
    return r;
  });
}
