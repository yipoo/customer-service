import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const sso = await prisma.ssoConfig.findMany();
    const users = await prisma.user.count({ where: { totpEnabled: true } });
    const total = await prisma.user.count({ where: { deletedAt: null } });
    return { sso, totp: { enabled: users, total } };
  });

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-xl font-semibold">安全</h1>
      <Section title="双因素认证 (2FA)">
        <p className="text-xs text-slate-600 mb-3">{data.totp.enabled} / {data.totp.total} 个账号已开启 TOTP。可强制全员开启。</p>
        <button className="text-xs bg-blue-600 text-white px-3 h-7 rounded-md">强制全员开启</button>
      </Section>

      <Section title="SSO 单点登录">
        <div className="space-y-2">
          {['SAML 2.0', 'OIDC', '飞书', '钉钉', '企业微信', '阿里云'].map((p) => (
            <div key={p} className="flex justify-between items-center bg-white border rounded px-3 py-2">
              <div className="text-sm">{p}</div>
              <span className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">未配置</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="IP 白名单">
        <p className="text-xs text-slate-600 mb-2">配置后，后台和工作台只能从指定 IP 段访问。</p>
        <textarea placeholder="每行一个 IP / CIDR，例：192.168.1.0/24" className="w-full h-24 px-3 py-2 rounded-md border text-sm font-mono"></textarea>
      </Section>

      <Section title="密码策略">
        <ul className="text-xs space-y-1 text-slate-600">
          <li>✓ 最小长度 8</li>
          <li>✓ 必须包含字母 + 数字</li>
          <li>✓ Argon2id 哈希存储</li>
          <li>✓ 失败 5 次锁定 15 分钟</li>
        </ul>
      </Section>

      <Section title="数据加密">
        <ul className="text-xs space-y-1 text-slate-600">
          <li>✓ TLS 1.3 传输加密 + HSTS</li>
          <li>✓ 敏感字段 pgcrypto + envelope (KMS) at-rest 加密</li>
          <li>✓ 邮箱 / 手机字段使用 SHA-256 + pepper 做查找哈希</li>
          <li>✓ 端到端加密（X25519 + AES-GCM）可选开启</li>
        </ul>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border p-4">
      <div className="text-sm font-medium mb-2">{title}</div>
      {children}
    </div>
  );
}
