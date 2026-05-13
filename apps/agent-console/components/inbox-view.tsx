'use client';
import { useEffect, useMemo, useState } from 'react';
import { ConversationPane } from './conversation-pane';

interface ConvSummary {
  id: string;
  status: string;
  priority: string;
  language: string | null;
  intentScore: number;
  lastMessageAt: string;
  rating: number | null;
  visitor: { id: string; name: string; country: string | null; locale: string | null; intentScore: number };
  channelType: string;
  channelName: string;
  lastMessage: string;
  lastMessageDirection: string;
}

interface InitialData {
  myActive: ConvSummary[];
  unassigned: ConvSummary[];
}

export function InboxView({ initial }: { initial: InitialData }) {
  const [tab, setTab] = useState<'mine' | 'unassigned'>(initial.myActive.length > 0 ? 'mine' : 'unassigned');
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [data, setData] = useState(initial);

  const list = tab === 'mine' ? data.myActive : data.unassigned;
  const activeConv = useMemo(
    () => [...data.myActive, ...data.unassigned].find((c) => c.id === activeTab) ?? null,
    [data, activeTab],
  );

  const openConv = (id: string) => {
    if (!openTabs.includes(id)) setOpenTabs([...openTabs, id]);
    setActiveTab(id);
  };
  const closeTab = (id: string) => {
    setOpenTabs((t) => t.filter((x) => x !== id));
    if (activeTab === id) setActiveTab(openTabs.find((x) => x !== id) ?? null);
  };

  // Poll every 8s for new inbox items
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await fetch('/api/conversations/inbox').then((r) => r.json());
        if (r.ok) setData(r.data);
      } catch {
        // ignore
      }
    }, 8000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex h-full">
      {/* Left: list */}
      <div className="w-80 border-r border-slate-200 bg-white flex flex-col">
        <div className="p-2 border-b border-slate-100 flex gap-1">
          {(['mine', 'unassigned'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={[
                'flex-1 px-3 py-1.5 text-xs rounded-md font-medium',
                tab === t ? 'bg-blue-100 text-blue-700' : 'text-slate-600 hover:bg-slate-100',
              ].join(' ')}
            >
              {t === 'mine' ? `我的（${data.myActive.length}）` : `队列（${data.unassigned.length}）`}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto">
          {list.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">暂无会话</div>
          ) : (
            list.map((c) => (
              <button
                key={c.id}
                onClick={() => openConv(c.id)}
                className={[
                  'w-full text-left px-3 py-2.5 border-b border-slate-50 hover:bg-slate-50 transition-colors',
                  activeTab === c.id && 'bg-blue-50',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-xs font-medium text-slate-700">
                    {c.visitor.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium text-slate-900 truncate flex items-center gap-1">
                        {c.intentScore >= 80 ? <span title="高意向">⭐</span> : null}
                        {c.visitor.name}
                        {c.priority === 'high' || c.priority === 'urgent' ? (
                          <span className="text-[10px] bg-red-100 text-red-700 px-1 rounded">{c.priority}</span>
                        ) : null}
                      </div>
                      <div className="text-[10px] text-slate-400">{relTime(c.lastMessageAt)}</div>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-1 rounded">{c.channelType}</span>
                      {c.language ? <span className="text-[10px] text-slate-500">{c.language}</span> : null}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{c.lastMessage}</div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: tabs + active conversation */}
      <div className="flex-1 flex flex-col">
        {/* Tabs row */}
        <div className="h-9 flex items-center bg-white border-b border-slate-200 overflow-x-auto">
          {openTabs.length === 0 ? (
            <div className="px-4 text-xs text-slate-400">点击左侧会话开始</div>
          ) : (
            openTabs.map((id) => {
              const c = [...data.myActive, ...data.unassigned].find((x) => x.id === id);
              if (!c) return null;
              return (
                <div
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={[
                    'h-9 px-3 flex items-center gap-2 border-r border-slate-100 cursor-pointer text-xs',
                    activeTab === id ? 'bg-slate-50 font-medium' : 'hover:bg-slate-50',
                  ].join(' ')}
                >
                  <span className="truncate max-w-[120px]">{c.visitor.name}</span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(id);
                    }}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    ✕
                  </span>
                </div>
              );
            })
          )}
        </div>
        <div className="flex-1 overflow-hidden">
          {activeConv ? (
            <ConversationPane conv={activeConv} />
          ) : (
            <div className="flex items-center justify-center h-full text-slate-400 text-sm">
              选择左侧的会话以开始
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function relTime(s: string): string {
  const d = new Date(s);
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return d.toLocaleDateString('zh-CN');
}
