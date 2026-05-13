export default function Page() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-1">质检规则</h1>
      <p className="text-xs text-slate-500 mb-4">配置违规词库、销售机会提示规则、评分维度权重。</p>
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-lg border p-4">
          <div className="font-medium text-sm mb-3">评分维度权重（总和 100%）</div>
          <div className="space-y-2 text-xs">
            {[
              ['礼貌', 15], ['专业准确', 25], ['响应速度', 15], ['解决问题', 25], ['情绪管理', 20],
            ].map(([k, v]) => (
              <div key={k as string} className="flex items-center gap-3">
                <div className="w-20">{k as string}</div>
                <div className="flex-1 h-1.5 bg-slate-100 rounded">
                  <div className="h-full bg-blue-500 rounded" style={{ width: `${v}%` }} />
                </div>
                <div className="w-10 text-right">{v as number}%</div>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white rounded-lg border p-4">
          <div className="font-medium text-sm mb-3">实时规则</div>
          <ul className="text-xs space-y-1.5">
            <li>🚫 检测不当用语 → 红色弹窗主管</li>
            <li>⚠️ 检测越权承诺 → 黄色提示客服</li>
            <li>💰 销售机会未跟进 → 30 秒后推送话术</li>
            <li>😢 客户怒气未共情 → 提示先共情</li>
            <li>🧊 话术僵硬 → 提示加 emoji</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
