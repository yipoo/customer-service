'use client';
import { usePathname, useRouter } from 'next/navigation';

const items: { key: string; label: string; icon?: string; section?: string }[] = [
  { key: '/dashboard', label: '实时大屏', icon: '📊' },
  { key: '/team', label: '团队', icon: '👥', section: '团队管理' },
  { key: '/skill-groups', label: '技能组' },
  { key: '/schedules', label: '排班' },
  { key: '/routing', label: '路由策略', icon: '🧭', section: '路由' },
  { key: '/widget', label: 'Widget 装修', icon: '🎨', section: '渠道' },
  { key: '/channels', label: '渠道接入' },
  { key: '/knowledge-base', label: '知识库', icon: '📚', section: '内容' },
  { key: '/ai', label: 'AI 配置', icon: '🤖', section: 'AI' },
  { key: '/qc', label: '质检规则' },
  { key: '/workorders', label: '工单', icon: '📋', section: '工单' },
  { key: '/customers', label: '客户档案', icon: '🧾', section: '客户' },
  { key: '/reports', label: '报表', icon: '📈', section: '数据' },
  { key: '/data-qa', label: '自然语言问答' },
  { key: '/integrations', label: '集成市场', icon: '🔌', section: '集成' },
  { key: '/api-keys', label: 'API & Webhook' },
  { key: '/billing', label: '计费 / 发票', icon: '💳', section: '账户' },
  { key: '/security', label: '安全', icon: '🔒', section: '设置' },
  { key: '/settings', label: '公司信息' },
  { key: '/audit', label: '审计日志' },
];

export function AdminNav({ role: _role }: { role: string }) {
  const path = usePathname();
  const router = useRouter();
  let last = '';
  return (
    <aside className="w-52 border-r border-slate-200 bg-white flex flex-col">
      <nav className="flex-1 overflow-y-auto py-2 px-1.5">
        {items.map((it) => {
          const showHead = it.section && it.section !== last;
          if (showHead) last = it.section!;
          const active = path === it.key;
          return (
            <div key={it.key}>
              {showHead ? (
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-3 mb-1 px-2.5">{it.section}</div>
              ) : null}
              <button
                onClick={() => router.push(it.key)}
                className={[
                  'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors text-left',
                  active ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-700 hover:bg-slate-100',
                ].join(' ')}
              >
                {it.icon ? <span>{it.icon}</span> : null}
                <span>{it.label}</span>
              </button>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
