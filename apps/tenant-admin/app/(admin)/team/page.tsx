import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { InviteButton } from '../../../components/invite-button';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const s = await requireSession();
  const users = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: { agentSkills: { include: { skillGroup: true } } },
    }),
  );

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-xl font-semibold text-slate-900">团队 — 客服管理</h1>
        <InviteButton />
      </div>
      <div className="bg-white rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="text-left p-3">姓名</th>
              <th className="text-left p-3">邮箱</th>
              <th className="text-left p-3">角色</th>
              <th className="text-left p-3">状态</th>
              <th className="text-left p-3">技能组</th>
              <th className="text-left p-3">2FA</th>
              <th className="text-left p-3">最后登录</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="p-3 flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-xs font-medium">
                    {u.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-sm font-medium">{u.name}</div>
                    {u.employeeId ? <div className="text-[10px] text-slate-400">{u.employeeId}</div> : null}
                  </div>
                </td>
                <td className="p-3 text-xs">{u.email}</td>
                <td className="p-3"><span className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{u.role}</span></td>
                <td className="p-3"><StatusDot status={u.status} /></td>
                <td className="p-3 text-xs">
                  {u.agentSkills.map((s) => (
                    <span key={s.skillGroupId} className="inline-block bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded mr-1 text-[10px]">
                      {s.skillGroup.name}
                    </span>
                  ))}
                </td>
                <td className="p-3 text-xs">{u.totpEnabled ? '✓ 已开启' : <span className="text-amber-600">未开启</span>}</td>
                <td className="p-3 text-xs text-slate-500">
                  {u.lastLoginAt ? u.lastLoginAt.toLocaleString('zh-CN') : '从未'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  const map: Record<string, { c: string; t: string }> = {
    online: { c: 'bg-emerald-500', t: '在线' },
    busy: { c: 'bg-amber-500', t: '忙碌' },
    away: { c: 'bg-slate-300', t: '离开' },
    break_time: { c: 'bg-blue-300', t: '小休' },
    offline: { c: 'bg-slate-400', t: '下班' },
    disabled: { c: 'bg-red-500', t: '已停用' },
  };
  const m = map[status] ?? map['offline']!;
  return <span className="text-xs flex items-center gap-1"><span className={`w-2 h-2 rounded-full ${m.c}`} />{m.t}</span>;
}
