'use client';
import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') ?? '/';

  const [email, setEmail] = useState('owner@cooyo.local');
  const [password, setPassword] = useState('owner-pass-123');
  const [totp, setTotp] = useState('');
  const [need2fa, setNeed2fa] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setErr(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password, totpCode: totp || undefined }),
      });
      const data = await res.json();
      if (!data.ok) {
        if (data.error?.code === 'TOTP_REQUIRED') {
          setNeed2fa(true);
          setErr('请输入两步验证码');
        } else if (data.error?.code === 'LOCKED') {
          setErr(`登录失败次数过多，请稍后再试`);
        } else {
          setErr(data.error?.message ?? '登录失败');
        }
      } else {
        router.push(next);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="w-full max-w-sm bg-white rounded-xl shadow-md p-6 border border-slate-200">
        <div className="text-center mb-6">
          <div className="w-12 h-12 mx-auto bg-blue-600 rounded-xl flex items-center justify-center text-white text-xl font-bold mb-3">
            CS
          </div>
          <h1 className="text-lg font-semibold text-slate-900">客户后台</h1>
          <p className="text-xs text-slate-500 mt-1">管理客服 SaaS 配置 / 报表 / 计费</p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">邮箱</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full h-9 px-3 rounded-md border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full h-9 px-3 rounded-md border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          {need2fa ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">两步验证码</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totp}
                onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
                autoFocus
                className="w-full h-9 px-3 rounded-md border border-slate-200 text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ) : null}
          {err ? <div className="text-xs text-red-600">{err}</div> : null}
          <button
            onClick={submit}
            disabled={loading}
            className="w-full h-9 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-md text-sm font-medium"
          >
            {loading ? '登录中...' : '登录'}
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 text-[11px] text-slate-500">
          <div>测试账号:</div>
          <div className="mt-1 font-mono">owner@cooyo.local · owner-pass-123</div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-slate-500">加载...</div>}>
      <LoginInner />
    </Suspense>
  );
}
