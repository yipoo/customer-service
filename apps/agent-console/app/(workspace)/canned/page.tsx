import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant, type CannedReply } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function CannedPage() {
  const s = await requireSession();
  const list = await withTenant<CannedReply[]>({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.cannedReply.findMany({ orderBy: { usageCount: 'desc' }, take: 100 }),
  );
  return (
    <div className="h-full overflow-y-auto p-6">
      <h1 className="text-lg font-semibold mb-4">快捷回复</h1>
      <div className="bg-white rounded-lg border border-slate-200 divide-y">
        {list.map((c) => (
          <div key={c.id} className="p-3">
            <div className="flex items-center gap-2">
              <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">/{c.shortcut}</code>
              <span className="text-[10px] bg-blue-100 text-blue-700 px-1 rounded">{c.scope}</span>
              <span className="text-[10px] text-slate-400">使用 {c.usageCount} 次</span>
            </div>
            <div className="text-sm text-slate-700 mt-1">{c.content}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
