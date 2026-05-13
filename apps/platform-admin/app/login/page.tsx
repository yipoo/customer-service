'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('super@cs.local');
  const [password, setPassword] = useState('super-admin-123');
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const d = await r.json();
    if (!d.ok) {
      setErr(d.error?.message ?? '登录失败');
    } else {
      router.push('/');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900">
      <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-2xl">
        <div className="text-center mb-6">
          <div className="w-12 h-12 mx-auto bg-slate-900 rounded-xl flex items-center justify-center text-white font-bold mb-3">⚙</div>
          <h1 className="text-lg font-semibold">平台超管</h1>
          <p className="text-xs text-slate-500 mt-1">仅限运维 / SRE 访问</p>
        </div>
        <div className="space-y-3">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="邮箱" className="w-full h-9 px-3 rounded-md border text-sm" />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码" className="w-full h-9 px-3 rounded-md border text-sm" />
          {err ? <div className="text-xs text-red-600">{err}</div> : null}
          <button onClick={submit} className="w-full h-9 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-sm">登录</button>
        </div>
        <div className="mt-4 text-[10px] text-slate-400 font-mono">super@cs.local · super-admin-123</div>
      </div>
    </div>
  );
}
