'use client';
import { useState } from 'react';

interface Result {
  sql: string;
  explanation: string;
  rows: unknown[];
  viz: string;
}

const PRESETS = [
  '本周满意度比上周低多少？',
  '最近 7 天每个渠道的会话数',
  '当前在线高意向访客有多少',
  '客服按接单数排名 TOP 10',
  '近 30 天新增客户数',
];

export function DataQaClient() {
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const ask = async (question?: string) => {
    const text = (question ?? q).trim();
    if (!text) return;
    setLoading(true);
    setResult(null);
    try {
      const r = await fetch('/api/data-qa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: text }) });
      const d = await r.json();
      if (d.ok) setResult(d.data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="flex gap-2 mb-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ask()}
          placeholder="你想知道什么？例：上周满意度比前一周低了多少？"
          className="flex-1 h-10 px-3 rounded-md border text-sm"
        />
        <button onClick={() => ask()} disabled={loading} className="bg-blue-600 disabled:opacity-50 text-white px-4 rounded-md text-sm">
          {loading ? '思考中...' : '提问'}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {PRESETS.map((p) => (
          <button key={p} onClick={() => ask(p)} className="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">
            {p}
          </button>
        ))}
      </div>
      {result ? (
        <div className="bg-white rounded-lg border p-4 space-y-3">
          <div>
            <div className="text-xs text-slate-500 mb-1">解释</div>
            <div className="text-sm">{result.explanation}</div>
          </div>
          {result.sql ? (
            <div>
              <div className="text-xs text-slate-500 mb-1">SQL（已通过安全沙箱）</div>
              <pre className="text-[11px] bg-slate-900 text-emerald-200 p-2 rounded overflow-x-auto">{result.sql}</pre>
            </div>
          ) : null}
          {Array.isArray(result.rows) && result.rows.length > 0 ? (
            <div>
              <div className="text-xs text-slate-500 mb-1">结果（{result.rows.length} 条）</div>
              <pre className="text-[11px] bg-slate-50 p-2 rounded overflow-x-auto max-h-80">{JSON.stringify(result.rows, replacer, 2)}</pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function replacer(_k: string, v: unknown) {
  return typeof v === 'bigint' ? Number(v) : v;
}
