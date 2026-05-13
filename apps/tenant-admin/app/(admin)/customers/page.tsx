import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const visitors = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.visitor.findMany({ where: { deletedAt: null }, orderBy: { lastSeenAt: 'desc' }, take: 200, include: { tags: { include: { tag: true } } } }),
  );
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">客户档案</h1>
      <div className="bg-white rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr><th className="text-left p-3">姓名</th><th className="text-left p-3">国家</th><th className="text-left p-3">会话</th><th className="text-left p-3">意图</th><th className="text-left p-3">标签</th><th className="text-left p-3">最后活动</th></tr>
          </thead>
          <tbody>
            {visitors.map((v) => (
              <tr key={v.id} className="border-t border-slate-100">
                <td className="p-3">{v.name ?? '匿名'}</td>
                <td className="p-3 text-xs">{v.country ?? '-'}</td>
                <td className="p-3">{v.totalSessions}</td>
                <td className="p-3">{v.intentScore >= 80 ? <span className="text-amber-500">⭐</span> : null}{v.intentScore}</td>
                <td className="p-3">{v.tags.map((t) => <span key={t.tagId} className="bg-slate-100 text-[10px] px-1.5 rounded mr-1">{t.tag.name}</span>)}</td>
                <td className="p-3 text-xs text-slate-500">{v.lastSeenAt.toLocaleString('zh-CN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
