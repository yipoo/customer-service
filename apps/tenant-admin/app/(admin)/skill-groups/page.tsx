import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const groups = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.skillGroup.findMany({ include: { agents: { include: { user: true } } } }),
  );
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">技能组</h1>
      <div className="grid grid-cols-2 gap-4">
        {groups.map((g) => (
          <div key={g.id} className="bg-white rounded-lg border p-4">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-medium">{g.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">{g.description}</div>
              </div>
              <div className="text-xs text-slate-400">默认上限 {g.defaultCapacity}</div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {g.agents.map((a) => (
                <span key={a.userId} className="text-xs bg-slate-100 px-2 py-0.5 rounded">{a.user.name}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
