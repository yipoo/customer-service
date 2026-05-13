import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { getUsageSnapshot, PlanConfig, computeYearlyBillCents } from '@cs/shared-billing';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const org = await prisma.organization.findUnique({ where: { id: s.organizationId } });
    const sub = await prisma.subscription.findFirst({ where: { status: 'active' } });
    const usage = await getUsageSnapshot(prisma, s.organizationId);
    const invoices = await prisma.invoice.findMany({ orderBy: { createdAt: 'desc' }, take: 10 });
    return { org, sub, usage, invoices };
  });

  const plan = data.usage.plan;
  const cfg = PlanConfig[plan];

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-xl font-semibold">计费 / 发票</h1>

      <div className="bg-white rounded-lg border p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs text-slate-500">当前套餐</div>
            <div className="text-2xl font-semibold mt-1">{cfg.name}</div>
            <div className="text-xs text-slate-500 mt-1">{data.sub?.seats ?? 0} 座席 · 年付 ¥{computeYearlyBillCents(plan, data.sub?.seats ?? 0) / 100}</div>
          </div>
          <button className="bg-blue-600 text-white text-xs px-3 h-8 rounded-md">升级 / 变更座席</button>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-4">
          <Quota label="AI 消息" used={data.usage.aiMessages.used} limit={data.usage.aiMessages.limit} />
          <Quota label="座席" used={data.usage.seats.used} limit={data.usage.seats.limit === 99999 ? -1 : data.usage.seats.limit} />
          <Quota label="存储 (MB)" used={data.usage.storage.usedMb} limit={1024 * 10} />
        </div>
        {data.usage.predictedOverageCents > 0 ? (
          <div className="mt-3 p-2.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
            ⚠️ 本月超额预测：¥{data.usage.predictedOverageCents / 100}
          </div>
        ) : null}
      </div>

      <div className="bg-white rounded-lg border p-5">
        <div className="font-medium mb-3">历史发票</div>
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500"><tr><th className="text-left p-2">编号</th><th className="text-left p-2">金额</th><th className="text-left p-2">状态</th><th className="text-left p-2">日期</th></tr></thead>
          <tbody>{data.invoices.map((i) => (
            <tr key={i.id} className="border-t"><td className="p-2 font-mono text-xs">{i.number}</td><td className="p-2">¥{i.amountCents / 100}</td><td className="p-2 text-xs">{i.status}</td><td className="p-2 text-xs">{i.issuedAt?.toLocaleDateString('zh-CN') ?? i.createdAt.toLocaleDateString('zh-CN')}</td></tr>
          ))}{data.invoices.length === 0 ? <tr><td colSpan={4} className="p-4 text-center text-xs text-slate-400">暂无</td></tr> : null}</tbody>
        </table>
      </div>
    </div>
  );
}

function Quota({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="text-xs text-slate-500 mb-1">{label}</div>
      <div className="flex justify-between text-sm mb-1"><span>{used.toLocaleString()}</span><span className="text-slate-400">{limit < 0 ? '无限' : limit.toLocaleString()}</span></div>
      <div className="h-1.5 bg-slate-100 rounded"><div className={`h-full rounded ${pct > 80 ? 'bg-amber-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}
