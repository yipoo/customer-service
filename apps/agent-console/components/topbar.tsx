'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function TopBar({ name, email, role }: { name: string; email: string; role: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<'online' | 'busy' | 'away' | 'offline'>('online');
  const [open, setOpen] = useState(false);

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };

  return (
    <header className="h-12 flex items-center justify-between px-4 border-b border-slate-200 bg-white">
      <div className="flex items-center gap-3">
        <div className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center text-white font-bold text-sm">CS</div>
        <div className="text-sm font-semibold text-slate-900">客服工作台</div>
      </div>
      <div className="flex-1 max-w-md mx-6">
        <input
          placeholder="Cmd+K 全局搜索：客户 / 会话 / 知识库"
          className="w-full h-8 px-3 rounded-md bg-slate-100 border border-transparent focus:bg-white focus:border-slate-300 text-xs"
        />
      </div>
      <div className="flex items-center gap-3">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="text-xs h-7 px-2 rounded-md border border-slate-200 bg-white"
        >
          <option value="online">🟢 在线</option>
          <option value="busy">🟠 忙碌</option>
          <option value="away">⚪ 离开</option>
          <option value="offline">⚫ 下班</option>
        </select>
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
                <div className="text-[11px] text-slate-500 mt-0.5">角色：{role}</div>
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
