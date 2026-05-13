import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const s = await requireSession();
  const stats = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const [todayConvs, ratings, totalActive] = await Promise.all([
      prisma.conversation.count({ where: { participants: { some: { userId: s.userId } }, startedAt: { gte: today } } }),
      prisma.conversation.aggregate({ where: { participants: { some: { userId: s.userId } }, rating: { not: null } }, _avg: { rating: true }, _count: true }),
      prisma.conversation.count({ where: { participants: { some: { userId: s.userId, leftAt: null } }, status: { in: ['active', 'pending'] } } }),
    ]);
    return { todayConvs, avgRating: ratings._avg.rating ?? 0, ratedCount: ratings._count, totalActive };
  });

  return (
    <div className="h-full overflow-y-auto p-6">
      <h1 className="text-lg font-semibold mb-4">我的统计</h1>
      <div className="grid grid-cols-4 gap-4">
        <Stat label="今日会话" value={stats.todayConvs} />
        <Stat label="当前进行中" value={stats.totalActive} />
        <Stat label="平均满意度" value={Number(stats.avgRating).toFixed(1)} suffix={`/ 5 · ${stats.ratedCount} 条`} />
        <Stat label="Copilot 采纳率" value="—" suffix="开发中" />
      </div>
    </div>
  );
}

function Stat({ label, value, suffix }: { label: string; value: string | number; suffix?: string }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-semibold mt-2">{value}</div>
      {suffix ? <div className="text-[10px] text-slate-400 mt-1">{suffix}</div> : null}
    </div>
  );
}
