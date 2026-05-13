import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const s = await requireSession();
  const users = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.user.findMany({ where: { deletedAt: null }, orderBy: { name: 'asc' } }),
  );
  return (
    <div className="h-full overflow-y-auto p-6">
      <h1 className="text-lg font-semibold mb-4">同事</h1>
      <div className="grid grid-cols-3 gap-3">
        {users.map((u) => (
          <div key={u.id} className="bg-white rounded-lg border border-slate-200 p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center font-medium">
              {u.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{u.name}</div>
              <div className="text-xs text-slate-500">{u.role} · {u.status}</div>
              <div className="text-[10px] text-slate-400 truncate">{u.email}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
