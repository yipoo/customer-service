const INTEGRATIONS = [
  { cat: 'CRM', items: ['Salesforce', 'HubSpot', '销售易', '纷享销客', '飞书 CRM', '简道云'] },
  { cat: '电商', items: ['淘宝', '京东', '拼多多', 'Shopify', 'WooCommerce', '抖音电商'] },
  { cat: '工单', items: ['飞书', '钉钉', '企业微信', 'Jira'] },
  { cat: '数据', items: ['神策', 'GrowingIO', '友盟', 'Metabase', 'Superset'] },
  { cat: '支付', items: ['支付宝', '微信支付', 'Stripe', 'Apple Pay'] },
  { cat: 'AI 模型', items: ['Anthropic', 'OpenAI', '文心一言', '通义千问', '智谱', 'DeepSeek'] },
];

export default function Page() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-1">集成市场</h1>
      <p className="text-xs text-slate-500 mb-4">连接到您熟悉的 CRM / 电商 / 工单 / 数据 / 支付 / AI 平台。每个集成都有独立配置 + 测试连接。</p>
      <div className="space-y-5">
        {INTEGRATIONS.map((g) => (
          <div key={g.cat}>
            <div className="text-xs font-medium text-slate-600 mb-2">{g.cat}</div>
            <div className="grid grid-cols-4 gap-2">
              {g.items.map((it) => (
                <div key={it} className="bg-white rounded-lg border p-3 flex items-center justify-between">
                  <span className="text-sm">{it}</span>
                  <button className="text-xs text-blue-600 hover:underline">配置</button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
