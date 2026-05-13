'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function AdminTopBar({ name, email, role }: { name: string; email: string; role: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };
  return (
    <header className="h-12 flex items-center justify-between px-4 border-b border-slate-200 bg-white">
      <div className="flex items-center gap-3">
        <div className="w-7 h-7 rounded-md bg-slate-900 flex items-center justify-center text-white font-bold text-sm">CS</div>
        <div className="text-sm font-semibold text-slate-900">客户后台</div>
        <div className="text-[10px] text-slate-400">v0.1</div>
      </div>
      <div className="flex items-center gap-3">
        <button className="text-xs text-slate-600 hover:text-slate-900">帮助中心</button>
        <a href="http://localhost:3001" target="_blank" className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 py-1 rounded-md">
          打开工作台 →
        </a>
        <div className="relative">
          <button
            onClick={() => setOpen((v) => !v)}
            className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 flex items-center justify-center text-sm font-medium text-slate-700"
          >
            {name.slice(0, 1).toUpperCase()}
          </button>
          {open ? (
            <div className="absolute right-0 top-9 w-56 bg-white shadow-lg rounded-md border border-slate-200 py-1 z-50">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-sm font-medium text-slate-900">{name}</div>
                <div className="text-[11px] text-slate-500 truncate">{email}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{role}</div>
              </div>
              <button onClick={logout} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
                退出登录
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
