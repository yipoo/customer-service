import { NextRequest, NextResponse } from 'next/server';
import { prisma, applyTenantIsolation, appendAudit, withTenant } from '@cs/shared-db';
import { verifyPassword, signAccessToken, signRefreshToken, recordFailedLogin, clearFailedLogin, isLocked, verifyTotp } from '@cs/shared-auth';
import { LoginSchema } from '@cs/shared-types';

applyTenantIsolation(prisma);

export async function POST(req: NextRequest) {
  let body;
  try {
    body = LoginSchema.parse(await req.json());
  } catch (e) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_INPUT', message: (e as Error).message } }, { status: 400 });
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const ua = req.headers.get('user-agent') ?? '';

  const lockKey = `login:${body.email}:${ip}`;
  const lock = isLocked(lockKey);
  if (lock.locked) {
    return NextResponse.json({ ok: false, error: { code: 'LOCKED', message: '登录失败次数过多，请 15 分钟后重试' } }, { status: 429 });
  }

  // Auth lookup must bypass tenant filter (we don't know the org until we resolve the user)
  const user = await withTenant({ organizationId: '', isPlatformAdmin: true }, () =>
    prisma.user.findFirst({
      where: { email: body.email, deletedAt: null },
      include: { organization: true },
    }),
  );

  if (!user || !user.passwordHash) {
    recordFailedLogin(lockKey);
    return NextResponse.json({ ok: false, error: { code: 'INVALID_CREDENTIALS', message: '邮箱或密码错误' } }, { status: 401 });
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return NextResponse.json({ ok: false, error: { code: 'ACCOUNT_LOCKED', message: '账号已锁定，请联系管理员' } }, { status: 403 });
  }

  if (user.organization.status === 'suspended' || user.organization.status === 'deleted') {
    return NextResponse.json({ ok: false, error: { code: 'ORG_SUSPENDED' } }, { status: 403 });
  }

  const ok = await verifyPassword(user.passwordHash, body.password);
  if (!ok) {
    recordFailedLogin(lockKey);
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: { increment: 1 } },
    });
    await appendAudit(prisma, {
      organizationId: user.organizationId,
      userId: user.id,
      action: 'auth.login.failed',
      ipAddress: ip,
      userAgent: ua,
    });
    return NextResponse.json({ ok: false, error: { code: 'INVALID_CREDENTIALS', message: '邮箱或密码错误' } }, { status: 401 });
  }

  if (user.totpEnabled) {
    if (!body.totpCode) {
      return NextResponse.json({ ok: false, error: { code: 'TOTP_REQUIRED', message: '请输入两步验证码' } }, { status: 401 });
    }
    if (!user.totpSecret || !verifyTotp(user.totpSecret, body.totpCode)) {
      recordFailedLogin(lockKey);
      return NextResponse.json({ ok: false, error: { code: 'TOTP_INVALID', message: '验证码错误' } }, { status: 401 });
    }
  }

  clearFailedLogin(lockKey);
  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lastLoginAt: new Date(), lastLoginIp: ip },
  });

  const access = await signAccessToken({
    userId: user.id,
    organizationId: user.organizationId,
    email: user.email,
    name: user.name,
    role: user.role,
  });
  const refresh = await signRefreshToken(user.id, body.deviceFingerprint);

  // persist session
  await prisma.session.create({
    data: {
      userId: user.id,
      token: access.slice(-40),
      refreshToken: refresh.slice(-40),
      deviceFingerprint: body.deviceFingerprint,
      userAgent: ua,
      ipAddress: ip,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    },
  });

  await appendAudit(prisma, {
    organizationId: user.organizationId,
    userId: user.id,
    action: 'auth.login.success',
    ipAddress: ip,
    userAgent: ua,
  });

  const res = NextResponse.json({
    ok: true,
    data: {
      user: { id: user.id, email: user.email, name: user.name, role: user.role, organizationId: user.organizationId, organizationName: user.organization.name },
    },
  });
  res.cookies.set('cs_access', access, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 60 * 15, path: '/' });
  res.cookies.set('cs_refresh', refresh, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 60 * 60 * 24 * 7, path: '/' });
  return res;
}
