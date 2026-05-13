import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const articles = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.kBArticle.findMany({
      where: { deletedAt: null },
      include: { category: true },
      orderBy: { updatedAt: 'desc' },
    }),
  );
  return (
    <div className="p-6">
      <div className="flex justify-between mb-4">
        <h1 className="text-xl font-semibold">知识库管理</h1>
        <button className="bg-blue-600 text-white text-xs px-3 h-8 rounded-md">+ 新建文章</button>
      </div>
      <div className="bg-white rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="text-left p-3">标题</th>
              <th className="text-left p-3">分类</th>
              <th className="text-left p-3">状态</th>
              <th className="text-left p-3">命中</th>
              <th className="text-left p-3">浏览</th>
              <th className="text-left p-3">更新</th>
            </tr>
          </thead>
          <tbody>
            {articles.map((a) => (
              <tr key={a.id} className="border-t border-slate-100">
                <td className="p-3 font-medium">{a.title}</td>
                <td className="p-3 text-xs text-slate-600">{a.category?.name ?? '-'}</td>
                <td className="p-3 text-xs">{a.status}</td>
                <td className="p-3 text-xs">{a.hitCount}</td>
                <td className="p-3 text-xs">{a.viewCount}</td>
                <td className="p-3 text-xs text-slate-500">{a.updatedAt.toLocaleDateString('zh-CN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
