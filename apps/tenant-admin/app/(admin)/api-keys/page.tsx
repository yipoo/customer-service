import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const [keys, hooks] = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    return [
      await prisma.apiKey.findMany({ orderBy: { createdAt: 'desc' } }),
      await prisma.webhookEndpoint.findMany({ orderBy: { createdAt: 'desc' } }),
    ];
  });

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-xl font-semibold">API & Webhook</h1>

      <section>
        <div className="flex justify-between mb-2"><div className="font-medium">API Keys</div><button className="text-xs bg-blue-600 text-white px-3 h-7 rounded-md">+ 新建</button></div>
        <div className="bg-white rounded-lg border">
          {keys.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">暂无 API Key</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="text-left p-3">名称</th><th className="text-left p-3">前缀</th><th className="text-left p-3">范围</th><th className="text-left p-3">IP 白名单</th><th className="text-left p-3">过期</th></tr></thead>
              <tbody>{keys.map((k) => (
                <tr key={k.id} className="border-t"><td className="p-3">{k.name}</td><td className="p-3 font-mono text-xs">{k.keyPrefix}…</td><td className="p-3 text-xs">{k.scopes.join(', ')}</td><td className="p-3 text-xs">{k.ipAllowlist.join(',') || '不限'}</td><td className="p-3 text-xs">{k.expiresAt?.toLocaleDateString('zh-CN') ?? '永久'}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </section>

      <section>
        <div className="flex justify-between mb-2"><div className="font-medium">Webhook 端点</div><button className="text-xs bg-blue-600 text-white px-3 h-7 rounded-md">+ 新建</button></div>
        <div className="bg-white rounded-lg border">
          {hooks.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">暂无 Webhook</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="text-left p-3">URL</th><th className="text-left p-3">订阅事件</th><th className="text-left p-3">状态</th><th className="text-left p-3">最后投递</th></tr></thead>
              <tbody>{hooks.map((h) => (
                <tr key={h.id} className="border-t"><td className="p-3 font-mono text-xs">{h.url}</td><td className="p-3 text-xs">{h.events.join(', ')}</td><td className="p-3 text-xs">{h.isActive ? '启用' : '关闭'}</td><td className="p-3 text-xs">{h.lastDeliveryAt?.toLocaleString('zh-CN') ?? '-'}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
