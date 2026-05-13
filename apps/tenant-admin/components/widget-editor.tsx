'use client';
import { useState } from 'react';

export function WidgetEditor({ orgSlug, initial, channelId }: { orgSlug: string; initial: Record<string, unknown>; channelId: string }) {
  const initialTheme = (initial.theme as { primary?: string }) ?? {};
  const [primary, setPrimary] = useState<string>(initialTheme.primary ?? '#2563eb');
  const [welcomeText, setWelcomeText] = useState<string>((initial.welcomeText as string) ?? '您好！需要帮助吗？我们一般在 1 分钟内回复。');
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setSaved(false);
    await fetch('/api/widget/save', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channelId, config: { theme: { primary }, welcomeText } }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const embedCode = `<script async\n  src="${typeof window !== 'undefined' ? window.location.origin.replace(':3002', ':3010') : 'http://localhost:3010'}/embed.js"\n  data-org="${orgSlug}"\n  data-color="${primary}">\n</script>`;

  return (
    <div className="grid grid-cols-2 gap-6">
      <div className="space-y-4">
        <div className="bg-white rounded-lg border p-4">
          <div className="text-sm font-medium mb-3">外观</div>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">主色</label>
              <div className="flex gap-2">
                <input type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="w-12 h-9 rounded" />
                <input value={primary} onChange={(e) => setPrimary(e.target.value)} className="flex-1 h-9 px-3 rounded-md border text-sm font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">欢迎语</label>
              <textarea value={welcomeText} onChange={(e) => setWelcomeText(e.target.value)} className="w-full h-24 px-3 py-2 rounded-md border text-sm" />
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border p-4">
          <div className="text-sm font-medium mb-3">嵌入代码</div>
          <pre className="text-[10px] bg-slate-900 text-emerald-200 p-3 rounded overflow-x-auto">{embedCode}</pre>
          <button onClick={() => navigator.clipboard.writeText(embedCode)} className="mt-2 text-xs text-blue-600 hover:underline">📋 复制</button>
        </div>
        <button onClick={save} className="bg-blue-600 hover:bg-blue-700 text-white px-4 h-9 rounded-md text-sm">保存配置</button>
        {saved ? <span className="text-xs text-emerald-700 ml-3">已保存</span> : null}
      </div>
      <div className="bg-white rounded-lg border p-4">
        <div className="text-sm font-medium mb-3">实时预览</div>
        <div className="relative h-96 bg-slate-50 rounded-md border overflow-hidden">
          <div className="absolute bottom-4 right-4">
            <div className="w-14 h-14 rounded-full shadow-lg flex items-center justify-center cursor-pointer" style={{ background: primary }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
            </div>
          </div>
          <div className="absolute bottom-24 right-4 w-72 bg-white rounded-xl shadow-xl border overflow-hidden">
            <div className="px-3 py-2 text-white text-sm" style={{ background: primary }}>客服在线</div>
            <div className="p-3">
              <div className="bg-slate-100 rounded-lg p-2 text-xs">{welcomeText}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
