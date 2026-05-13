import Script from 'next/script';

export default function DemoPage() {
  return (
    <main className="min-h-screen p-8 bg-white">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold text-slate-900">演示页：酷悦电商</h1>
        <p className="text-slate-600 mt-2">
          这个页面演示了把客服 widget 嵌入到任意网站的效果。右下角应该会出现聊天图标。
        </p>
        <div className="mt-8 grid grid-cols-2 gap-6">
          <div className="border rounded-lg p-4">
            <div className="h-32 bg-slate-100 rounded mb-3"></div>
            <h3 className="font-medium">商品 A</h3>
            <p className="text-sm text-slate-600">¥199</p>
          </div>
          <div className="border rounded-lg p-4">
            <div className="h-32 bg-slate-100 rounded mb-3"></div>
            <h3 className="font-medium">商品 B</h3>
            <p className="text-sm text-slate-600">¥299</p>
          </div>
        </div>
      </div>
      <Script src="/embed.js" data-org="cooyo-demo" strategy="afterInteractive" />
    </main>
  );
}
