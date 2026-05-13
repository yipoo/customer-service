import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function QueuePage() {
  const s = await requireSession();
  const items = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.conversation.findMany({
      where: { status: { in: ['pending', 'queued'] }, participants: { none: {} } },
      include: { visitor: true, channel: true },
      orderBy: { lastMessageAt: 'asc' },
      take: 100,
    }),
  );
  const now = Date.now();
  return (
    <div className="h-full overflow-y-auto p-6">
      <h1 className="text-lg font-semibold text-slate-900 mb-4">队列 — 待分配会话</h1>
      <div className="bg-white rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500 border-b border-slate-100">
            <tr>
              <th className="text-left p-3">客户</th>
              <th className="text-left p-3">渠道</th>
              <th className="text-left p-3">语言</th>
              <th className="text-left p-3">意图分</th>
              <th className="text-left p-3">等候</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => {
              const wait = Math.floor((now - c.lastMessageAt.getTime()) / 1000);
              const red = wait > 60;
              return (
                <tr key={c.id} className="border-b border-slate-50">
                  <td className="p-3">{c.visitor.name ?? '匿名'}</td>
                  <td className="p-3 text-xs text-slate-500">{c.channel.type}</td>
                  <td className="p-3 text-xs">{c.language ?? '-'}</td>
                  <td className="p-3">{c.intentScore >= 80 ? <span className="text-amber-500">⭐</span> : null} {c.intentScore}</td>
                  <td className={`p-3 text-xs ${red ? 'text-red-600 font-semibold' : 'text-slate-600'}`}>{wait}s</td>
                </tr>
              );
            })}
            {items.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-slate-400 text-xs">队列为空</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
