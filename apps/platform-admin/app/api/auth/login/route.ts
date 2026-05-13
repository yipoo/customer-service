import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@cs/shared-db';
import { verifyPassword, recordFailedLogin, clearFailedLogin, isLocked } from '@cs/shared-auth';
import { sign } from '../../../../lib/session';
import { z } from 'zod';

const Schema = z.object({ email: z.string().email(), password: z.string().min(6).max(200) });

export async function POST(req: NextRequest) {
  const body = Schema.parse(await req.json());
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const lockKey = `pa-login:${body.email}:${ip}`;
  const lock = isLocked(lockKey);
  if (lock.locked) {
    return NextResponse.json({ ok: false, error: { code: 'LOCKED' } }, { status: 429 });
  }
  const pa = await prisma.platformAdmin.findUnique({ where: { email: body.email } });
  if (!pa) {
    recordFailedLogin(lockKey);
    return NextResponse.json({ ok: false, error: { code: 'INVALID_CREDENTIALS' } }, { status: 401 });
  }
  const ok = await verifyPassword(pa.passwordHash, body.password);
  if (!ok) {
    recordFailedLogin(lockKey);
    return NextResponse.json({ ok: false, error: { code: 'INVALID_CREDENTIALS' } }, { status: 401 });
  }
  clearFailedLogin(lockKey);
  await prisma.platformAdmin.update({ where: { id: pa.id }, data: { lastLoginAt: new Date() } });
  const token = await sign({ paId: pa.id, email: pa.email, name: pa.name, role: pa.role });
  const res = NextResponse.json({ ok: true });
  res.cookies.set('cs_pa', token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 8, path: '/' });
  return res;
}
