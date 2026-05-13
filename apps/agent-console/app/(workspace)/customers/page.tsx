import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function CustomersPage() {
  const s = await requireSession();
  const visitors = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.visitor.findMany({
      where: { deletedAt: null },
      orderBy: { lastSeenAt: 'desc' },
      take: 100,
      include: { tags: { include: { tag: true } } },
    }),
  );
  return (
    <div className="h-full overflow-y-auto p-6">
      <h1 className="text-lg font-semibold text-slate-900 mb-4">客户档案</h1>
      <div className="bg-white rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500 border-b">
            <tr>
              <th className="text-left p-3">姓名</th>
              <th className="text-left p-3">国家</th>
              <th className="text-left p-3">语言</th>
              <th className="text-left p-3">会话数</th>
              <th className="text-left p-3">意图分</th>
              <th className="text-left p-3">标签</th>
              <th className="text-left p-3">最后活动</th>
            </tr>
          </thead>
          <tbody>
            {visitors.map((v) => (
              <tr key={v.id} className="border-b border-slate-50">
                <td className="p-3">{v.name ?? '匿名'}</td>
                <td className="p-3 text-xs">{v.country ?? '-'}</td>
                <td className="p-3 text-xs">{v.locale ?? '-'}</td>
                <td className="p-3">{v.totalSessions}</td>
                <td className="p-3">{v.intentScore}</td>
                <td className="p-3">
                  {v.tags.map((t) => (
                    <span key={t.tagId} className="inline-block bg-slate-100 text-slate-700 text-[10px] px-1.5 rounded mr-1">
                      {t.tag.name}
                    </span>
                  ))}
                </td>
                <td className="p-3 text-xs text-slate-500">{v.lastSeenAt.toLocaleString('zh-CN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
