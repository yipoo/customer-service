import { prisma } from '@cs/shared-db';
import { requireSession } from '../lib/session';
import { LogoutLink } from '../components/logout-link';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const s = await requireSession();
  const [
    totalOrgs,
    activeOrgs,
    trialingOrgs,
    selfHostedOrgs,
    totalUsers,
    todayAiMessages,
    monthlyConvs,
    monthlyMsgs,
    recentOrgs,
    failureRate,
  ] = await Promise.all([
    prisma.organization.count(),
    prisma.organization.count({ where: { status: 'active' } }),
    prisma.organization.count({ where: { status: 'trialing' } }),
    prisma.organization.count({ where: { plan: 'self_hosted' } }),
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.aISession.count({ where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
    prisma.conversation.count({ where: { startedAt: { gte: new Date(new Date().setDate(1)) } } }),
    prisma.message.count({ where: { createdAt: { gte: new Date(new Date().setDate(1)) } } }),
    prisma.organization.findMany({ orderBy: { createdAt: 'desc' }, take: 10, include: { subscriptions: { where: { status: 'active' }, take: 1 } } }),
    prisma.aISession.aggregate({ _count: true, where: { status: { in: ['failure', 'fallback'] }, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
  ]);

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-900 text-white px-6 py-3 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-slate-700 flex items-center justify-center">⚙</div>
          <div className="text-sm font-semibold">CS 平台超管</div>
          <div className="text-[10px] text-slate-400">v0.1 · superuser</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs">{s.name}</div>
          <LogoutLink />
        </div>
      </header>
      <main className="p-6 space-y-6">
        <h1 className="text-xl font-semibold text-slate-900">全平台概览</h1>
        <div className="grid grid-cols-4 gap-4">
          <Card label="总租户数" value={totalOrgs} />
          <Card label="活跃租户" value={activeOrgs} accent="emerald" />
          <Card label="试用中" value={trialingOrgs} accent="amber" />
          <Card label="私有化" value={selfHostedOrgs} accent="blue" />
        </div>
        <div className="grid grid-cols-4 gap-4">
          <Card label="总用户" value={totalUsers} />
          <Card label="近 24h AI 调用" value={todayAiMessages.toLocaleString()} />
          <Card label="本月会话" value={monthlyConvs.toLocaleString()} />
          <Card label="本月消息" value={monthlyMsgs.toLocaleString()} />
        </div>
        <Section title="最近注册的租户">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 bg-slate-50">
              <tr><th className="text-left p-3">名称</th><th className="text-left p-3">套餐</th><th className="text-left p-3">状态</th><th className="text-left p-3">座席</th><th className="text-left p-3">注册时间</th></tr>
            </thead>
            <tbody>
              {recentOrgs.map((o) => (
                <tr key={o.id} className="border-t border-slate-100">
                  <td className="p-3 font-medium">{o.name} <span className="text-[10px] text-slate-400">/{o.slug}</span></td>
                  <td className="p-3 text-xs">{o.plan}</td>
                  <td className="p-3 text-xs"><span className={`px-1.5 py-0.5 rounded ${o.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{o.status}</span></td>
                  <td className="p-3 text-xs">{o.subscriptions[0]?.seats ?? '-'}</td>
                  <td className="p-3 text-xs text-slate-500">{o.createdAt.toLocaleDateString('zh-CN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <div className="grid grid-cols-2 gap-4">
          <Section title="AI 健康度">
            <div className="text-sm">
              近 24h AI 调用：<span className="font-semibold">{todayAiMessages}</span>
            </div>
            <div className="text-sm mt-1">
              失败 / 降级：<span className={failureRate._count > 100 ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>{failureRate._count}</span>
            </div>
          </Section>
          <Section title="平台特性开关">
            <ul className="text-xs space-y-1">
              <li>· cobrowse_v2 · 20% rollout</li>
              <li>· nl2sql_v2 · 50% rollout</li>
              <li>· e2e_encryption · 单租户灰度</li>
            </ul>
          </Section>
        </div>
      </main>
    </div>
  );
}

function Card({ label, value, accent }: { label: string; value: string | number; accent?: 'emerald' | 'amber' | 'blue' }) {
  const colors: Record<string, string> = { emerald: 'text-emerald-700', amber: 'text-amber-700', blue: 'text-blue-700' };
  return (
    <div className="bg-white rounded-lg border p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${accent ? colors[accent] : ''}`}>{value}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border">
      <div className="p-3 border-b border-slate-100 text-sm font-medium">{title}</div>
      <div className="p-3">{children}</div>
    </div>
  );
}
