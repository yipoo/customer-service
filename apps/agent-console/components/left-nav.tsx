'use client';
import { usePathname, useRouter } from 'next/navigation';

const items = [
  { key: '/inbox', label: '收件箱', icon: '📥' },
  { key: '/queue', label: '队列', icon: '⏳' },
  { key: '/customers', label: '客户', icon: '👥' },
  { key: '/knowledge-base', label: '知识库', icon: '📚' },
  { key: '/workorders', label: '工单', icon: '📋' },
  { key: '/canned', label: '快捷回复', icon: '⚡' },
  { key: '/team', label: '同事', icon: '🧑‍💼' },
  { key: '/reports', label: '我的统计', icon: '📊' },
];

export function LeftNav({ role: _role }: { role: string }) {
  const path = usePathname();
  const router = useRouter();
  return (
    <aside className="w-44 border-r border-slate-200 bg-white flex flex-col">
      <nav className="flex-1 py-3 px-1">
        {items.map((it) => {
          const active = path?.startsWith(it.key);
          return (
            <button
              key={it.key}
              onClick={() => router.push(it.key)}
              className={[
                'w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-sm transition-colors',
                active ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-700 hover:bg-slate-100',
              ].join(' ')}
            >
              <span>{it.icon}</span>
              <span>{it.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-2 border-t border-slate-100">
        <div className="text-[10px] text-slate-400 px-2">v0.1 · AI-native</div>
      </div>
    </aside>
  );
}
