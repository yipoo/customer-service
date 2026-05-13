export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8 bg-slate-50">
      <div className="max-w-2xl text-center">
        <h1 className="text-3xl font-bold text-slate-900">客服 Widget 演示</h1>
        <p className="text-slate-600 mt-4">
          这是 widget app 的根页面。要看实际 widget，请把以下 script 嵌入你的网站：
        </p>
        <pre className="mt-4 p-4 bg-slate-900 text-emerald-200 rounded-lg text-xs text-left overflow-x-auto">
{`<script async
  src="http://localhost:3010/embed.js"
  data-org="cooyo-demo">
</script>`}
        </pre>
        <p className="text-slate-500 mt-6 text-sm">
          也可以打开 <a className="text-blue-600 underline" href="/demo">/demo</a> 看嵌入示例页。
        </p>
      </div>
    </main>
  );
}
