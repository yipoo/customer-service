import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const last7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [total, byChannel, byRating, topAgents, byLocale] = await Promise.all([
      prisma.conversation.count({ where: { startedAt: { gte: last7d } } }),
      prisma.$queryRaw<{ type: string; count: bigint }[]>`
        SELECT c.type, COUNT(*)::bigint as count
        FROM conversations conv
        JOIN channels c ON c.id = conv."channelId"
        WHERE conv."organizationId" = ${s.organizationId}::uuid AND conv."startedAt" >= ${last7d}
        GROUP BY c.type ORDER BY count DESC`,
      prisma.conversation.groupBy({ by: ['rating'], _count: true, where: { rating: { not: null }, startedAt: { gte: last7d } } }),
      prisma.$queryRaw<{ name: string; count: bigint; avg_rating: number | null }[]>`
        SELECT u.name, COUNT(DISTINCT cp."conversationId")::bigint as count,
               AVG(c.rating)::float as avg_rating
        FROM users u
        JOIN conversation_participants cp ON cp."userId" = u.id
        JOIN conversations c ON c.id = cp."conversationId"
        WHERE u."organizationId" = ${s.organizationId}::uuid AND c."startedAt" >= ${last7d}
        GROUP BY u.id, u.name
        ORDER BY count DESC LIMIT 10`,
      prisma.visitor.groupBy({ by: ['locale'], _count: true, where: { locale: { not: null } }, orderBy: { _count: { locale: 'desc' } }, take: 8 }),
    ]);
    return { total, byChannel, byRating, topAgents, byLocale };
  });

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-xl font-semibold">报表（近 7 天）</h1>
      <div className="grid grid-cols-2 gap-4">
        <Panel title="会话总数 / 各渠道">
          <div className="text-3xl font-semibold mb-3">{data.total}</div>
          <div className="space-y-1.5">
            {data.byChannel.map((c) => (
              <div key={c.type} className="flex items-center justify-between text-xs">
                <span className="text-slate-700">{c.type}</span>
                <span className="font-mono">{String(c.count)}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="满意度分布">
          {data.byRating.map((r) => (
            <div key={r.rating ?? '-'} className="flex items-center gap-2 mb-1 text-xs">
              <span className="w-6">{r.rating ?? '-'}★</span>
              <div className="flex-1 h-2 bg-slate-100 rounded"><div className="h-full bg-emerald-500 rounded" style={{ width: `${Math.min(100, r._count * 4)}%` }} /></div>
              <span className="font-mono">{r._count}</span>
            </div>
          ))}
        </Panel>
        <Panel title="客服绩效 TOP 10">
          <table className="w-full text-xs">
            <thead className="text-slate-500"><tr><th className="text-left p-1">姓名</th><th className="text-right p-1">会话</th><th className="text-right p-1">满意度</th></tr></thead>
            <tbody>
              {data.topAgents.map((a) => (
                <tr key={a.name} className="border-t border-slate-100">
                  <td className="p-1">{a.name}</td>
                  <td className="p-1 text-right font-mono">{String(a.count)}</td>
                  <td className="p-1 text-right">{a.avg_rating ? Number(a.avg_rating).toFixed(2) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="客户语言分布">
          {data.byLocale.map((l) => (
            <div key={l.locale} className="flex justify-between text-xs">
              <span>{l.locale}</span>
              <span className="font-mono">{l._count}</span>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border p-4">
      <div className="text-sm font-medium mb-3">{title}</div>
      {children}
    </div>
  );
}
