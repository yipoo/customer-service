import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const next7 = new Date(today); next7.setDate(next7.getDate() + 7);
  const items = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.schedule.findMany({
      where: { shiftDate: { gte: today, lt: next7 } },
      include: { user: true },
      orderBy: { shiftDate: 'asc' },
    }),
  );
  const byDay = items.reduce((acc, s) => {
    const k = s.shiftDate.toISOString().slice(0, 10);
    (acc[k] = acc[k] ?? []).push(s);
    return acc;
  }, {} as Record<string, typeof items>);
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">排班表（未来 7 天）</h1>
      <div className="grid grid-cols-7 gap-2">
        {Object.entries(byDay).map(([d, list]) => (
          <div key={d} className="bg-white rounded-lg border p-2">
            <div className="text-xs font-medium text-slate-700">{d}</div>
            <div className="mt-2 space-y-1">
              {list.map((s) => (
                <div key={s.id} className="text-[10px] bg-blue-50 text-blue-700 rounded px-1.5 py-0.5">{s.user.name}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
