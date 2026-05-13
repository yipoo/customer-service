import { NextResponse } from 'next/server';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set('cs_access', '', { maxAge: 0, path: '/' });
  res.cookies.set('cs_refresh', '', { maxAge: 0, path: '/' });
  return res;
}
