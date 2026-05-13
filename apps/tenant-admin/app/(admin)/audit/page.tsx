import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant, verifyAuditChain } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const logs = await prisma.auditLog.findMany({
      orderBy: { id: 'desc' },
      take: 100,
      include: { user: { select: { name: true, email: true } } },
    });
    return { logs };
  });
  const broken = await verifyAuditChain(prisma).catch(() => null);

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-xl font-semibold">审计日志</h1>
        <div className="text-xs">
          {broken === null ? <span className="text-emerald-700">✓ 哈希链完整</span> : <span className="text-red-700">⚠ 链断裂于 #{String(broken)}</span>}
        </div>
      </div>
      <div className="bg-white rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr><th className="text-left p-3">时间</th><th className="text-left p-3">操作人</th><th className="text-left p-3">操作</th><th className="text-left p-3">资源</th><th className="text-left p-3">IP</th><th className="text-left p-3">Hash</th></tr>
          </thead>
          <tbody>
            {data.logs.map((l) => (
              <tr key={String(l.id)} className="border-t border-slate-100">
                <td className="p-3 text-xs">{l.createdAt.toLocaleString('zh-CN')}</td>
                <td className="p-3 text-xs">{l.user?.name ?? '-'}</td>
                <td className="p-3 text-xs">{l.action}</td>
                <td className="p-3 text-xs">{l.resourceType ?? '-'} {l.resourceId ? `#${l.resourceId.slice(0, 8)}` : ''}</td>
                <td className="p-3 text-xs font-mono">{l.ipAddress ?? '-'}</td>
                <td className="p-3 text-[10px] font-mono text-slate-400">{l.hashCurrent.slice(0, 12)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
