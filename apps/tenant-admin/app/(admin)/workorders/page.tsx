import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const list = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.workOrder.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { assignee: true } }),
  );
  const byStatus = (status: string) => list.filter((w) => w.status === status).length;
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">工单</h1>
      <div className="grid grid-cols-5 gap-3 mb-4">
        <Card label="待处理" value={byStatus('open')} />
        <Card label="处理中" value={byStatus('in_progress')} />
        <Card label="等待客户" value={byStatus('waiting_customer')} />
        <Card label="已解决" value={byStatus('resolved')} />
        <Card label="已关闭" value={byStatus('closed')} />
      </div>
      <div className="bg-white rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr><th className="text-left p-3">编号</th><th className="text-left p-3">标题</th><th className="text-left p-3">状态</th><th className="text-left p-3">优先级</th><th className="text-left p-3">处理人</th><th className="text-left p-3">创建</th></tr>
          </thead>
          <tbody>
            {list.map((w) => (
              <tr key={w.id} className="border-t border-slate-100">
                <td className="p-3 text-xs font-mono">{w.number}</td>
                <td className="p-3">{w.title}</td>
                <td className="p-3 text-xs">{w.status}</td>
                <td className="p-3 text-xs">{w.priority}</td>
                <td className="p-3 text-xs">{w.assignee?.name ?? '未分配'}</td>
                <td className="p-3 text-xs text-slate-500">{w.createdAt.toLocaleDateString('zh-CN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Card({ label, value }: { label: string; value: number }) {
  return <div className="bg-white rounded-lg border p-3"><div className="text-xs text-slate-500">{label}</div><div className="text-xl font-semibold mt-1">{value}</div></div>;
}
