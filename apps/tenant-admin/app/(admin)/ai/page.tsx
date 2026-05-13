import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

const MODULES = [
  { key: 'bot', label: '机器人接待', desc: '识别意图 + RAG + Function Calling' },
  { key: 'copilot', label: 'Copilot 候选回复', desc: '客服每条消息后 3 条候选 + 改写' },
  { key: 'translate', label: '实时翻译', desc: '60+ 语种双母语视图，延迟 ≤ 400ms' },
  { key: 'qc', label: '自动质检', desc: '100% 会话实时评分 + 违规检测' },
  { key: 'intent', label: '意图识别', desc: '识别访客意图 + 主动出击高意向客户' },
  { key: 'emotion', label: '情绪检测', desc: '客户情绪 + 风险事件告警' },
  { key: 'rag', label: '知识库 RAG', desc: 'pgvector 向量检索 + BM25 重排' },
  { key: 'workorder_summary', label: '工单自动生成', desc: '会话结束自动总结成工单' },
  { key: 'nl2sql', label: '数据问答', desc: '老板自然语言查询，安全沙箱执行' },
  { key: 'humanize', label: '反 AI 套话', desc: 'Burstiness 调控 + 套话检测' },
];

export default async function Page() {
  const s = await requireSession();
  const configs = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, () =>
    prisma.aIConfig.findMany({ orderBy: { module: 'asc' } }),
  );
  const map = new Map(configs.map((c) => [c.module, c]));

  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-1">AI 配置</h1>
      <p className="text-xs text-slate-500 mb-4">11 个 AI 模块每个都可独立配置模型、Prompt、参数。Mock 模式开启时不调用真实 API。</p>
      <div className="grid grid-cols-2 gap-3">
        {MODULES.map((m) => {
          const c = map.get(m.key);
          return (
            <div key={m.key} className="bg-white rounded-lg border p-4">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-medium text-sm">{m.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{m.desc}</div>
                </div>
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${c?.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {c?.isActive ? '已启用' : '未启用'}
                </span>
              </div>
              <div className="mt-2 text-[10px] text-slate-500">
                {c ? `模型：${c.modelProvider}/${c.modelName}` : '未配置'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
