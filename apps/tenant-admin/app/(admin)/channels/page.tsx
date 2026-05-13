import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

const ALL_CHANNELS = [
  { type: 'web_widget', name: '网站 Widget', icon: '🌐' },
  { type: 'wechat_official', name: '微信公众号', icon: '💬' },
  { type: 'wecom', name: '企业微信', icon: '🏢' },
  { type: 'wechat_mp', name: '微信小程序', icon: '📱' },
  { type: 'telegram', name: 'Telegram', icon: '✈️' },
  { type: 'whatsapp', name: 'WhatsApp Business', icon: '🟢' },
  { type: 'messenger', name: 'Facebook Messenger', icon: '💌' },
  { type: 'instagram', name: 'Instagram DM', icon: '📷' },
  { type: 'douyin', name: '抖音私信', icon: '🎵' },
  { type: 'xiaohongshu', name: '小红书私信', icon: '📕' },
  { type: 'kuaishou', name: '快手私信', icon: '⚡' },
  { type: 'email', name: '邮件', icon: '📧' },
  { type: 'app_ios', name: 'iOS App SDK', icon: '🍎' },
  { type: 'app_android', name: 'Android App SDK', icon: '🤖' },
];

export default async function Page() {
  const s = await requireSession();
  const existing = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.channel.findMany({ where: { deletedAt: null } }),
  );
  const byType = new Map(existing.map((c) => [c.type, c]));

  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-1">渠道接入</h1>
      <p className="text-xs text-slate-500 mb-4">支持 14 种渠道。点击未启用渠道开始配置。</p>
      <div className="grid grid-cols-3 gap-3">
        {ALL_CHANNELS.map((ch) => {
          const c = byType.get(ch.type as never);
          return (
            <div key={ch.type} className="bg-white rounded-lg border p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-lg">{ch.icon}</div>
              <div className="flex-1">
                <div className="text-sm font-medium">{ch.name}</div>
                <div className="text-[10px] text-slate-500">{c ? `${c.isActive ? '✓ 已启用' : '已添加未启用'} · ${c.healthStatus}` : '未接入'}</div>
              </div>
              <button className="text-xs px-2.5 h-7 rounded-md border hover:bg-slate-50">{c ? '管理' : '接入'}</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
