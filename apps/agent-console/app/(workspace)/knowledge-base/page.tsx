import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function KBPage() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const cats = await prisma.kBCategory.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { articles: { where: { status: 'published' }, take: 50 } },
    });
    return cats;
  });

  return (
    <div className="h-full overflow-y-auto p-6">
      <h1 className="text-lg font-semibold text-slate-900 mb-4">知识库</h1>
      <div className="grid grid-cols-3 gap-4">
        {data.map((cat) => (
          <div key={cat.id} className="bg-white rounded-lg border border-slate-200 p-4">
            <div className="text-sm font-medium text-slate-900 mb-3">{cat.name}</div>
            <ul className="space-y-2">
              {cat.articles.map((a) => (
                <li key={a.id} className="text-xs text-slate-700 hover:text-blue-600 cursor-pointer">{a.title}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
