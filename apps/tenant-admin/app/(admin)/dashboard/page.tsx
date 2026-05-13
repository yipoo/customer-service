import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { getUsageSnapshot } from '@cs/shared-billing';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const [
      totalConvs,
      activeConvs,
      pendingConvs,
      avgRating,
      onlineAgents,
      totalAgents,
      todayConvs,
      hotVisitors,
      recentAlerts,
    ] = await Promise.all([
      prisma.conversation.count(),
      prisma.conversation.count({ where: { status: 'active' } }),
      prisma.conversation.count({ where: { status: { in: ['pending', 'queued'] } } }),
      prisma.conversation.aggregate({ where: { rating: { not: null } }, _avg: { rating: true } }),
      prisma.user.count({ where: { status: 'online' } }),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.conversation.count({ where: { startedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
      prisma.visitor.count({ where: { intentScore: { gte: 80 }, lastSeenAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
      prisma.auditLog.findMany({ where: { action: { contains: 'failed' } }, orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);
    const usage = await getUsageSnapshot(prisma, s.organizationId);
    return {
      totalConvs, activeConvs, pendingConvs,
      avgRating: avgRating._avg.rating ?? 0,
      onlineAgents, totalAgents,
      todayConvs, hotVisitors, recentAlerts,
      usage,
    };
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-semibold text-slate-900">实时大屏</h1>
        <div className="text-xs text-slate-500">更新于 {new Date().toLocaleString('zh-CN')}</div>
      </div>
      <div className="grid grid-cols-4 gap-4">
        <Card label="今日会话" value={data.todayConvs} />
        <Card label="进行中会话" value={data.activeConvs} accent="blue" />
        <Card label="队列" value={data.pendingConvs} accent={data.pendingConvs > 5 ? 'red' : 'default'} />
        <Card label="平均满意度" value={`${Number(data.avgRating).toFixed(1)} / 5`} accent="green" />
      </div>
      <div className="grid grid-cols-4 gap-4">
        <Card label="在线客服" value={`${data.onlineAgents} / ${data.totalAgents}`} />
        <Card label="高意向访客" value={data.hotVisitors} accent="amber" />
        <Card label="AI 用量" value={`${data.usage.aiMessages.used} / ${data.usage.aiMessages.limit}`} />
        <Card label="座席占用" value={`${data.usage.seats.used} / ${data.usage.seats.limit === 99999 ? '无限' : data.usage.seats.limit}`} />
      </div>
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="text-sm font-medium text-slate-900 mb-3">异常告警</div>
        {data.recentAlerts.length === 0 ? (
          <div className="text-xs text-slate-400">暂无异常</div>
        ) : (
          <div className="space-y-1.5">
            {data.recentAlerts.map((a) => (
              <div key={String(a.id)} className="text-xs text-slate-600 flex justify-between border-b border-slate-50 pb-1.5">
                <span>{a.action} · {a.resourceType ?? ''}</span>
                <span className="text-slate-400">{a.createdAt.toLocaleString('zh-CN')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Card({ label, value, accent = 'default' }: { label: string; value: string | number; accent?: 'default' | 'blue' | 'red' | 'green' | 'amber' }) {
  const colors: Record<string, string> = {
    default: 'text-slate-900',
    blue: 'text-blue-700',
    red: 'text-red-700',
    green: 'text-emerald-700',
    amber: 'text-amber-700',
  };
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold mt-2 ${colors[accent]}`}>{value}</div>
    </div>
  );
}
