'use client';
import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

interface ChatMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  content: string;
  ts: string;
  status?: 'sending' | 'sent' | 'delivered';
  type?: string;
  emotion?: string;
}

function WidgetInner() {
  const params = useSearchParams();
  const orgSlug = params.get('org') ?? '';
  const visitorId = params.get('v') ?? '';
  const pageUrl = params.get('page') ?? '';

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [agentName, setAgentName] = useState<string>('小爱');
  const [orgName, setOrgName] = useState<string>('客服');
  const [welcome, setWelcome] = useState<string>('您好！需要帮助吗？我们一般在 1 分钟内回复。');
  const [isTyping, setIsTyping] = useState(false);
  const [showOfflineForm, setShowOfflineForm] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Init conversation
  useEffect(() => {
    let mounted = true;
    parent.postMessage({ cs: 1, type: 'ready' }, '*');

    fetch(`/api/visitor/conversation`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orgSlug, visitorId, pageUrl }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!mounted || !d.ok) return;
        setConversationId(d.data.conversationId);
        setMessages(d.data.history ?? []);
        setAgentName(d.data.agentName ?? '小爱');
        setOrgName(d.data.orgName ?? '客服');
        setWelcome(d.data.welcome ?? welcome);
      })
      .catch(() => setShowOfflineForm(true));

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgSlug, visitorId, pageUrl]);

  // Connect WS
  useEffect(() => {
    if (!conversationId || !orgSlug || !visitorId) return;
    const base = process.env.NEXT_PUBLIC_REALTIME_URL ?? 'ws://localhost:4000';
    const url = `${base}?kind=visitor&org=${encodeURIComponent(orgSlug)}&visitorId=${encodeURIComponent(visitorId)}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'subscribe', payload: { conversationId }, ts: Date.now() }));
    };

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'message:new') {
          const m = data.payload;
          setMessages((prev) => {
            // dedupe
            if (prev.find((x) => x.id === m.id)) return prev;
            return [
              ...prev,
              {
                id: m.id,
                direction: m.direction,
                content: m.content,
                ts: m.createdAt,
                status: 'delivered',
                type: m.type,
                emotion: m.emotionDetected,
              },
            ];
          });
          if (m.direction === 'outbound') {
            parent.postMessage({ cs: 1, type: 'unread', count: 1 }, '*');
          }
        } else if (data.type === 'conversation:typing') {
          if (data.payload.who === 'agent') {
            setIsTyping(data.payload.isTyping);
          }
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
    };
  }, [conversationId, orgSlug, visitorId]);

  // Auto scroll
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, isTyping]);

  const send = async () => {
    if (!draft.trim() || !conversationId) return;
    const text = draft.trim();
    setDraft('');
    const localId = `local-${Date.now()}-${Math.random()}`;
    setMessages((m) => [...m, { id: localId, direction: 'inbound', content: text, ts: new Date().toISOString(), status: 'sending' }]);
    wsRef.current?.send(
      JSON.stringify({
        type: 'message:new',
        payload: { conversationId, content: text, type: 'text', clientMessageId: localId },
        ts: Date.now(),
      }),
    );
    // also trigger bot reply via API for resilience
    try {
      await fetch('/api/visitor/message', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ conversationId, orgSlug, visitorId, text, clientMessageId: localId }),
      });
    } catch {
      // ignore — ws fallback
    }
  };

  if (showOfflineForm) {
    return <OfflineForm orgSlug={orgSlug} visitorId={visitorId} />;
  }

  return (
    <div className="flex flex-col h-screen bg-white">
      <header className="px-4 py-3 bg-blue-600 text-white flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold">{orgName} 在线客服</div>
          <div className="text-[11px] opacity-90">客服 {agentName} 正在为您服务</div>
        </div>
        <button
          aria-label="关闭"
          onClick={() => parent.postMessage({ cs: 1, type: 'close' }, '*')}
          className="text-white hover:opacity-80 text-xl leading-none"
        >
          ×
        </button>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2 bg-slate-50">
        <div className="rounded-lg bg-white shadow-sm p-3 text-sm text-slate-700 border border-slate-200">
          {welcome}
        </div>
        {messages.map((m) => (
          <div key={m.id} className={m.direction === 'inbound' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={
                m.direction === 'inbound'
                  ? 'max-w-[75%] bg-blue-600 text-white px-3 py-2 rounded-lg rounded-tr-sm text-sm whitespace-pre-wrap break-words'
                  : 'max-w-[75%] bg-white text-slate-900 px-3 py-2 rounded-lg rounded-tl-sm text-sm whitespace-pre-wrap break-words shadow-sm border border-slate-200'
              }
            >
              {m.content}
              {m.status === 'sending' ? <span className="text-[10px] opacity-60 ml-1">⏳</span> : null}
            </div>
          </div>
        ))}
        {isTyping ? (
          <div className="flex justify-start">
            <div className="bg-white text-slate-600 px-3 py-2 rounded-lg text-sm shadow-sm border border-slate-200">
              <span className="inline-block w-1.5 h-1.5 bg-slate-400 rounded-full animate-pulse mr-1" />
              <span className="inline-block w-1.5 h-1.5 bg-slate-400 rounded-full animate-pulse mr-1" style={{ animationDelay: '120ms' }} />
              <span className="inline-block w-1.5 h-1.5 bg-slate-400 rounded-full animate-pulse" style={{ animationDelay: '240ms' }} />
            </div>
          </div>
        ) : null}
      </div>

      {/* Quick action chips */}
      <div className="px-3 py-2 flex flex-wrap gap-1 border-t border-slate-100 bg-white">
        {['查物流', '退款', '换货', '联系人工'].map((q) => (
          <button
            key={q}
            onClick={() => {
              setDraft(q);
              setTimeout(send, 50);
            }}
            className="text-xs px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="border-t border-slate-200 p-2 bg-white flex gap-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="输入消息..."
          rows={1}
          className="flex-1 resize-none rounded-md border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={send}
          disabled={!draft.trim()}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 rounded-md text-sm font-medium"
        >
          发送
        </button>
      </div>

      <div className="text-[10px] text-slate-400 text-center pb-1">由 CS 提供 · 安全加密通信</div>
    </div>
  );
}

function OfflineForm({ orgSlug, visitorId }: { orgSlug: string; visitorId: string }) {
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');

  const submit = async () => {
    await fetch('/api/visitor/offline', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orgSlug, visitorId, name, contact, message }),
    }).catch(() => null);
    setSubmitted(true);
  };

  return (
    <div className="flex flex-col h-screen bg-white p-4">
      <h2 className="text-lg font-semibold mb-1">留言</h2>
      <p className="text-sm text-slate-600 mb-4">客服暂时不在线，请留下联系方式，我们会在 4 小时内联系您。</p>
      {submitted ? (
        <div className="rounded-lg bg-emerald-50 text-emerald-800 p-4 text-sm">已提交，我们将在 4 小时内联系您。感谢您的耐心。</div>
      ) : (
        <div className="space-y-3">
          <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm" placeholder="姓名" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm" placeholder="手机或邮箱" value={contact} onChange={(e) => setContact(e.target.value)} />
          <textarea className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm h-24" placeholder="请描述您的问题" value={message} onChange={(e) => setMessage(e.target.value)} />
          <button onClick={submit} disabled={!name || !contact || !message} className="w-full bg-blue-600 disabled:opacity-50 text-white rounded-md py-2 text-sm font-medium">
            提交留言
          </button>
        </div>
      )}
    </div>
  );
}

export default function WidgetPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-slate-500">加载中...</div>}>
      <WidgetInner />
    </Suspense>
  );
}
