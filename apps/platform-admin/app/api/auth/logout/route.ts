import { NextResponse } from 'next/server';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set('cs_pa', '', { maxAge: 0, path: '/' });
  return res;
}
