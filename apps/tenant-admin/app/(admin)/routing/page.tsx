import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const rules = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.routingRule.findMany({ orderBy: { priority: 'asc' } }),
  );
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">路由策略</h1>
      <p className="text-xs text-slate-500 mb-4">规则按优先级顺序评估，命中即停。修改规则后立即生效，下一个会话开始应用。</p>
      <div className="bg-white rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="text-left p-3">优先级</th>
              <th className="text-left p-3">名称</th>
              <th className="text-left p-3">条件</th>
              <th className="text-left p-3">分配策略</th>
              <th className="text-left p-3">状态</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="p-3 text-xs font-mono">{r.priority}</td>
                <td className="p-3">{r.name}</td>
                <td className="p-3 text-xs text-slate-600">{JSON.stringify(r.matchConditions)}</td>
                <td className="p-3 text-xs text-slate-600">{(r.routeStrategy as { strategy?: string })?.strategy}</td>
                <td className="p-3 text-xs">{r.isActive ? '✓ 启用' : <span className="text-slate-400">已关闭</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
