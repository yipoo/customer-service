'use client';
import { useEffect, useRef, useState } from 'react';

interface ConvSummary {
  id: string;
  visitor: { id: string; name: string; country: string | null; locale: string | null; intentScore: number };
  channelType: string;
  channelName: string;
  language: string | null;
  intentScore: number;
}

interface Msg {
  id: string;
  direction: string;
  type: string;
  content: string;
  senderName?: string;
  createdAt: string;
  emotionDetected?: string;
  intentDetected?: string;
  aiGenerated?: boolean;
  translatedContent?: Record<string, string>;
}

export function ConversationPane({ conv }: { conv: ConvSummary }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadingSugg, setLoadingSugg] = useState(false);
  const [profile, setProfile] = useState<{ tags: string[]; orders: number; totalSpent: number; recentJourneys: { eventType: string; pageUrl: string | null; occurredAt: string }[] } | null>(null);
  const [showKB, setShowKB] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Load messages
  useEffect(() => {
    let mounted = true;
    fetch(`/api/conversations/${conv.id}/messages`)
      .then((r) => r.json())
      .then((d) => mounted && d.ok && setMessages(d.data.messages))
      .catch(() => {});
    fetch(`/api/conversations/${conv.id}/profile`)
      .then((r) => r.json())
      .then((d) => mounted && d.ok && setProfile(d.data))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [conv.id]);

  // Connect WS
  useEffect(() => {
    let mounted = true;
    // Get a fresh JWT via cookie - but ws doesn't read cookies cross-origin; we'd need a token endpoint
    fetch('/api/auth/ws-token')
      .then((r) => r.json())
      .then((d) => {
        if (!mounted || !d.ok) return;
        const base = process.env.NEXT_PUBLIC_REALTIME_URL ?? 'ws://localhost:4000';
        const ws = new WebSocket(`${base}?kind=agent&token=${encodeURIComponent(d.data.token)}`);
        wsRef.current = ws;
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'subscribe', payload: { conversationId: conv.id }, ts: Date.now() }));
        };
        ws.onmessage = (evt) => {
          try {
            const data = JSON.parse(evt.data);
            if (data.type === 'message:new') {
              setMessages((prev) => (prev.find((x) => x.id === data.payload.id) ? prev : [...prev, data.payload]));
              if (data.payload.direction === 'inbound') void refreshSuggestions();
            }
          } catch {
            // ignore
          }
        };
      })
      .catch(() => {});
    return () => {
      mounted = false;
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.id]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const refreshSuggestions = async () => {
    setLoadingSugg(true);
    try {
      const r = await fetch(`/api/conversations/${conv.id}/copilot`, { method: 'POST' });
      const d = await r.json();
      if (d.ok) setSuggestions(d.data.suggestions ?? []);
    } catch {
      setSuggestions([]);
    } finally {
      setLoadingSugg(false);
    }
  };

  useEffect(() => {
    if (messages.length > 0 && messages[messages.length - 1]!.direction === 'inbound') {
      void refreshSuggestions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  const send = async (text?: string) => {
    const content = (text ?? draft).trim();
    if (!content) return;
    setDraft('');
    setSuggestions([]);
    const clientId = `local-${Date.now()}`;
    setMessages((m) => [...m, { id: clientId, direction: 'outbound', type: 'text', content, createdAt: new Date().toISOString() }]);
    wsRef.current?.send(
      JSON.stringify({
        type: 'message:new',
        payload: { conversationId: conv.id, content, type: 'text', clientMessageId: clientId },
        ts: Date.now(),
      }),
    );
  };

  const rewrite = async (mode: 'polish' | 'shorten' | 'soften' | 'empathize') => {
    if (!draft.trim()) return;
    const r = await fetch('/api/ai/rewrite', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: draft, mode }),
    });
    const d = await r.json();
    if (d.ok) setDraft(d.data.text);
  };

  const transfer = async (targetUserId?: string, skillGroupId?: string) => {
    await fetch(`/api/conversations/${conv.id}/transfer`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetUserId, targetSkillGroupId: skillGroupId }),
    });
    setShowTransfer(false);
  };

  const close = async () => {
    await fetch(`/api/conversations/${conv.id}/close`, { method: 'POST' });
  };

  return (
    <div className="flex h-full">
      <div className="flex-1 flex flex-col bg-white">
        <div className="h-12 px-4 flex items-center justify-between border-b border-slate-200">
          <div>
            <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              {conv.intentScore >= 80 ? <span title="高意向客户">⭐</span> : null}
              {conv.visitor.name}
              {conv.visitor.country ? <span className="text-[10px] bg-slate-100 text-slate-600 px-1 rounded">{conv.visitor.country}</span> : null}
              {conv.language ? <span className="text-[10px] text-slate-500">{conv.language}</span> : null}
            </div>
            <div className="text-[11px] text-slate-500">渠道：{conv.channelName} · 意图分 {conv.intentScore}</div>
          </div>
          <div className="flex gap-1.5">
            <button onClick={() => setShowKB(true)} className="text-xs px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50">📚 知识库</button>
            <button onClick={() => setShowTransfer(true)} className="text-xs px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50">↗ 转接</button>
            <button onClick={close} className="text-xs px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50">✓ 结束</button>
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
          {messages.map((m) => (
            <div key={m.id} className={m.direction === 'outbound' || m.direction === 'internal' ? 'flex justify-end' : 'flex justify-start'}>
              <div className="max-w-[70%]">
                <div
                  className={[
                    'px-3 py-2 rounded-lg text-sm whitespace-pre-wrap break-words',
                    m.direction === 'outbound'
                      ? 'bg-blue-600 text-white rounded-tr-sm'
                      : m.direction === 'internal'
                      ? 'bg-amber-100 text-amber-900 border border-amber-200'
                      : 'bg-white text-slate-900 border border-slate-200 rounded-tl-sm',
                  ].join(' ')}
                >
                  {m.content}
                  {m.aiGenerated ? <div className="text-[9px] opacity-70 mt-0.5">🤖 AI 生成</div> : null}
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                  {new Date(m.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                  {m.emotionDetected ? <span>· {emotionEmoji(m.emotionDetected)}</span> : null}
                  {m.intentDetected ? <span>· {m.intentDetected}</span> : null}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Copilot suggestions */}
        {suggestions.length > 0 ? (
          <div className="border-t border-slate-200 bg-blue-50/40 px-3 py-2">
            <div className="text-[10px] font-medium text-blue-700 mb-1">💡 Copilot 候选（Tab 切换 · Enter 发送）</div>
            <div className="space-y-1">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => send(s)}
                  className="block w-full text-left px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 rounded text-xs"
                >
                  <span className="text-[10px] text-slate-400 mr-2">①②③</span>{s}
                </button>
              ))}
            </div>
          </div>
        ) : loadingSugg ? (
          <div className="border-t border-slate-200 px-3 py-2 text-[10px] text-slate-500">生成 Copilot 建议中...</div>
        ) : null}

        <div className="border-t border-slate-200 p-2 bg-white">
          <div className="flex gap-1 mb-1.5 items-center">
            <button onClick={() => rewrite('polish')} className="text-[10px] px-1.5 py-0.5 hover:bg-slate-100 rounded text-slate-600">润色</button>
            <button onClick={() => rewrite('shorten')} className="text-[10px] px-1.5 py-0.5 hover:bg-slate-100 rounded text-slate-600">缩短</button>
            <button onClick={() => rewrite('soften')} className="text-[10px] px-1.5 py-0.5 hover:bg-slate-100 rounded text-slate-600">更礼貌</button>
            <button onClick={() => rewrite('empathize')} className="text-[10px] px-1.5 py-0.5 hover:bg-slate-100 rounded text-slate-600">加共情</button>
            <span className="flex-1" />
            <span className="text-[10px] text-slate-400">Cmd+J 润色 · Enter 发送 · Shift+Enter 换行</span>
          </div>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
              if (e.key === 'j' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void rewrite('polish');
              }
            }}
            placeholder="输入回复，/ 调用快捷回复..."
            rows={3}
            className="w-full resize-none rounded-md border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="flex justify-between items-center mt-1.5">
            <div className="text-[10px] text-slate-400">{draft.length}/4000</div>
            <button
              onClick={() => send()}
              disabled={!draft.trim()}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 h-7 rounded-md text-xs font-medium"
            >
              发送
            </button>
          </div>
        </div>
      </div>

      {/* Right: visitor profile */}
      <div className="w-64 border-l border-slate-200 bg-white overflow-y-auto">
        <div className="p-3 border-b border-slate-100">
          <div className="text-xs font-semibold text-slate-700 mb-2">客户画像</div>
          <div className="space-y-1.5 text-xs">
            <div><span className="text-slate-500">姓名：</span>{conv.visitor.name}</div>
            <div><span className="text-slate-500">国家：</span>{conv.visitor.country ?? '-'}</div>
            <div><span className="text-slate-500">语言：</span>{conv.visitor.locale ?? '-'}</div>
            <div><span className="text-slate-500">意图分：</span><span className="font-semibold">{conv.intentScore}</span></div>
            {profile?.tags?.length ? (
              <div className="flex gap-1 flex-wrap">
                {profile.tags.map((t) => <span key={t} className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded text-[10px]">{t}</span>)}
              </div>
            ) : null}
          </div>
        </div>
        <div className="p-3 border-b border-slate-100">
          <div className="text-xs font-semibold text-slate-700 mb-2">最近行为</div>
          {profile?.recentJourneys?.length ? (
            <div className="space-y-1.5 text-[11px]">
              {profile.recentJourneys.slice(0, 6).map((j, i) => (
                <div key={i} className="text-slate-600">
                  <span className="text-slate-400">[{new Date(j.occurredAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}]</span> {j.eventType}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-slate-400">暂无行为数据</div>
          )}
        </div>
      </div>

      {showKB ? <KBSearchModal conversationId={conv.id} onClose={() => setShowKB(false)} onInsert={(t) => { setDraft((d) => d + (d ? '\n' : '') + t); setShowKB(false); }} /> : null}
      {showTransfer ? <TransferModal onTransfer={transfer} onClose={() => setShowTransfer(false)} /> : null}
    </div>
  );
}

function emotionEmoji(e: string): string {
  return { angry: '😡', disappointed: '😔', neutral: '😐', happy: '🙂', excited: '🤩' }[e] ?? '';
}

function KBSearchModal({ conversationId, onClose, onInsert }: { conversationId: string; onClose: () => void; onInsert: (text: string) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ title: string; text: string; score: number; articleId: string }[]>([]);
  const search = async () => {
    const r = await fetch('/api/kb/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q, conversationId }) });
    const d = await r.json();
    if (d.ok) setHits(d.data.hits);
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-10">
      <div className="bg-white rounded-lg w-full max-w-xl shadow-xl">
        <div className="p-3 border-b border-slate-100 flex gap-2">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} placeholder="搜索知识库..." className="flex-1 h-9 px-3 rounded-md border border-slate-200 text-sm" />
          <button onClick={search} className="bg-blue-600 text-white text-xs px-3 rounded-md">搜索</button>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 px-1">✕</button>
        </div>
        <div className="max-h-96 overflow-y-auto p-2 space-y-1.5">
          {hits.length === 0 ? <div className="p-6 text-center text-xs text-slate-400">输入关键词搜索</div> : null}
          {hits.map((h, i) => (
            <div key={i} className="p-2 rounded border border-slate-100 hover:border-slate-300 cursor-pointer" onClick={() => onInsert(h.text)}>
              <div className="text-xs font-medium text-slate-900">{h.title}</div>
              <div className="text-[11px] text-slate-600 mt-1 line-clamp-2">{h.text}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">命中分 {h.score.toFixed(2)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TransferModal({ onTransfer, onClose }: { onTransfer: (userId?: string, skillGroupId?: string) => void; onClose: () => void }) {
  const [agents, setAgents] = useState<{ id: string; name: string; role: string; status: string }[]>([]);
  const [skillGroups, setSkillGroups] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    fetch('/api/team/agents').then((r) => r.json()).then((d) => d.ok && setAgents(d.data));
    fetch('/api/team/skill-groups').then((r) => r.json()).then((d) => d.ok && setSkillGroups(d.data));
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-10">
      <div className="bg-white rounded-lg w-full max-w-md shadow-xl">
        <div className="p-3 border-b flex justify-between items-center">
          <div className="text-sm font-semibold">转接会话</div>
          <button onClick={onClose} className="text-slate-400">✕</button>
        </div>
        <div className="p-3 space-y-3">
          <div>
            <div className="text-xs font-medium mb-1.5">技能组</div>
            <div className="space-y-1">
              {skillGroups.map((g) => (
                <button key={g.id} onClick={() => onTransfer(undefined, g.id)} className="w-full text-left px-3 py-2 border rounded text-xs hover:bg-slate-50">→ {g.name}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium mb-1.5">具体客服</div>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {agents.map((a) => (
                <button key={a.id} onClick={() => onTransfer(a.id)} className="w-full text-left px-3 py-2 border rounded text-xs hover:bg-slate-50">{a.name} <span className="text-slate-400">· {a.status}</span></button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
