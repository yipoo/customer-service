import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function WorkOrdersPage() {
  const s = await requireSession();
  const list = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.workOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { assignee: true },
    }),
  );

  return (
    <div className="h-full overflow-y-auto p-6">
      <h1 className="text-lg font-semibold text-slate-900 mb-4">工单</h1>
      <div className="bg-white rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500 border-b">
            <tr>
              <th className="text-left p-3">编号</th>
              <th className="text-left p-3">标题</th>
              <th className="text-left p-3">状态</th>
              <th className="text-left p-3">优先级</th>
              <th className="text-left p-3">处理人</th>
              <th className="text-left p-3">创建时间</th>
            </tr>
          </thead>
          <tbody>
            {list.map((w) => (
              <tr key={w.id} className="border-b border-slate-50">
                <td className="p-3 text-xs font-mono text-slate-700">{w.number}</td>
                <td className="p-3">{w.title}</td>
                <td className="p-3"><span className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{w.status}</span></td>
                <td className="p-3 text-xs">{w.priority}</td>
                <td className="p-3 text-xs">{w.assignee?.name ?? '未分配'}</td>
                <td className="p-3 text-xs text-slate-500">{w.createdAt.toLocaleDateString('zh-CN')}</td>
              </tr>
            ))}
            {list.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-slate-400">暂无工单</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
