import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const org = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.organization.findUnique({ where: { id: s.organizationId } }),
  );
  return (
    <div className="p-6 space-y-4 max-w-2xl">
      <h1 className="text-xl font-semibold">公司信息</h1>
      <div className="bg-white rounded-lg border p-5 space-y-3">
        <Field label="公司名称" value={org?.name} />
        <Field label="子域 (slug)" value={org?.slug} />
        <Field label="行业" value={org?.industry ?? '-'} />
        <Field label="网站" value={org?.websiteUrl ?? '-'} />
        <Field label="时区" value={org?.timezone ?? 'Asia/Shanghai'} />
        <Field label="默认语言" value={org?.locale ?? 'zh-CN'} />
        <Field label="数据驻留区" value={org?.region ?? 'cn-east'} />
        <Field label="数据保留 (天)" value={String(org?.dataRetentionDays ?? 730)} />
        <Field label="当前套餐" value={org?.plan ?? 'free'} />
      </div>

      <h2 className="text-lg font-semibold pt-4">数据导出 / 销户</h2>
      <div className="bg-white rounded-lg border p-5 space-y-3">
        <button className="text-xs bg-blue-600 text-white px-3 h-8 rounded-md">下载我的全部数据 (GDPR / 个保法)</button>
        <div className="text-xs text-slate-500 mt-2">数据出境合规：默认中国数据中心。海外勾选才走海外节点。</div>
        <div className="border-t border-slate-100 pt-3 mt-3">
          <button className="text-xs text-red-600 hover:underline">永久删除账户（需密码 + 2FA 二次确认 · 30 天冷却）</button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex">
      <div className="w-32 text-xs text-slate-500">{label}</div>
      <div className="text-sm">{value ?? '-'}</div>
    </div>
  );
}
