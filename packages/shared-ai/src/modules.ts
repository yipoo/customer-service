/**
 * High-level AI module orchestration. Each function corresponds to one of the
 * 11 AI modules in docs/07-ai-modules.md.
 */
import type { PrismaClient } from '@cs/shared-db';
import type { AIGateway } from './gateway';
import { composeKbContext, searchKb } from './rag';
import { sanitizeNlSql, burstinessScore, detectAITalk } from './guards';

interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
  at?: Date;
}

// ----- 1. Bot reception -----
export async function botReply(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  conversationId: string,
  history: ConversationTurn[],
  opts: { agentName?: string; orgName?: string; tone?: string; tools?: { name: string; description: string; inputSchema: Record<string, unknown> }[] } = {},
): Promise<{ text: string; aiTalkFlags: string[]; usedTools: string[] }> {
  const lastUser = history.filter((m) => m.role === 'user').pop();
  const kbHits = lastUser ? await searchKb(prisma, gateway, organizationId, lastUser.content, 5) : [];
  const kb = composeKbContext(kbHits, 1500);
  const toolsList = opts.tools?.map((t) => `- ${t.name}: ${t.description}`).join('\n') ?? '';
  const res = await gateway.chat({
    organizationId,
    module: 'bot',
    conversationId,
    promptId: 'bot.v1',
    promptContext: { agentName: opts.agentName, orgName: opts.orgName, tone: opts.tone, kb, tools: toolsList },
    messages: history.map((h) => ({ role: h.role, content: h.content })),
    tools: opts.tools,
    maxTokens: 800,
    temperature: 0.7,
  });
  return {
    text: res.text,
    aiTalkFlags: detectAITalk(res.text),
    usedTools: res.toolCalls?.map((t) => t.name) ?? [],
  };
}

// ----- 2. Copilot -----
export async function copilotSuggest(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  conversationId: string,
  history: ConversationTurn[],
  opts: { count?: number; draft?: string; mode?: 'suggest' | 'rewrite' | 'translate' | 'shorten' | 'soften' | 'empathize'; language?: string } = {},
): Promise<string[]> {
  const lastUser = history.filter((m) => m.role === 'user').pop();
  const kbHits = lastUser ? await searchKb(prisma, gateway, organizationId, lastUser.content, 3) : [];
  const kb = composeKbContext(kbHits, 800);
  const res = await gateway.chat({
    organizationId,
    module: 'copilot',
    conversationId,
    promptId: 'copilot.v1',
    promptContext: { count: opts.count ?? 3, draft: opts.draft ?? '', kb, language: opts.language ?? '中文' },
    messages: history.map((h) => ({ role: h.role, content: h.content })),
    maxTokens: 400,
    temperature: 0.6,
  });
  // Try parse as JSON array of strings
  try {
    const m = res.text.match(/\[[\s\S]*\]/);
    if (m) {
      const arr = JSON.parse(m[0]) as string[];
      if (Array.isArray(arr) && arr.every((s) => typeof s === 'string')) {
        return arr.slice(0, opts.count ?? 3);
      }
    }
  } catch {
    // ignore
  }
  // Fallback split by newlines
  return res.text
    .split('\n')
    .map((s) => s.replace(/^[\s\-*\d.、。)）]+/, '').trim())
    .filter((s) => s.length > 0 && s.length < 200)
    .slice(0, opts.count ?? 3);
}

// ----- 3. Translation -----
export async function translateText(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  text: string,
  targetLang: string,
  opts: { style?: string; glossary?: Record<string, string>; conversationId?: string } = {},
): Promise<string> {
  if (!text.trim()) return '';
  const glossaryStr = opts.glossary
    ? Object.entries(opts.glossary).map(([k, v]) => `${k} → ${v}`).join('; ')
    : '';
  const res = await gateway.chat({
    organizationId,
    module: 'translate',
    conversationId: opts.conversationId,
    promptId: 'translate.v1',
    promptContext: { targetLang, style: opts.style ?? 'friendly', glossary: glossaryStr },
    messages: [{ role: 'user', content: text }],
    maxTokens: Math.max(200, text.length * 2),
    temperature: 0.3,
  });
  return res.text.replace(/^["「『](.+)["」』]$/, '$1').trim();
}

// ----- 4. QC / coaching -----
export async function autoQc(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  conversationId: string,
  history: ConversationTurn[],
): Promise<{ score: number; dimensions: Record<string, number>; violations: { type: string; detail: string; severity: string }[] }> {
  const res = await gateway.chat({
    organizationId,
    module: 'qc',
    conversationId,
    promptId: 'qc.v1',
    messages: history.map((h) => ({ role: h.role, content: h.content })),
    maxTokens: 400,
    temperature: 0.2,
  });
  try {
    const m = res.text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
  } catch {
    // ignore
  }
  return {
    score: 75,
    dimensions: { politeness: 80, accuracy: 75, response_speed: 70, resolution: 75, emotion: 75 },
    violations: [],
  };
}

// ----- 5. Intent detection -----
export async function detectIntent(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  text: string,
): Promise<{ intent: string; confidence: number; keywords: string[] }> {
  const res = await gateway.chat({
    organizationId,
    module: 'intent',
    promptId: 'intent.v1',
    messages: [{ role: 'user', content: text }],
    maxTokens: 150,
    temperature: 0.2,
  });
  try {
    const m = res.text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
  } catch {
    // ignore
  }
  return { intent: 'general_query', confidence: 0.5, keywords: [] };
}

// ----- 6. Emotion detection -----
export async function detectEmotion(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  text: string,
): Promise<{ emotion: string; score: number; risk_flags: string[] }> {
  const res = await gateway.chat({
    organizationId,
    module: 'emotion',
    promptId: 'emotion.v1',
    messages: [{ role: 'user', content: text }],
    maxTokens: 100,
    temperature: 0.2,
  });
  try {
    const m = res.text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
  } catch {
    // ignore
  }
  return { emotion: 'neutral', score: 0.6, risk_flags: [] };
}

// ----- 7. Intent score for proactive outreach -----
export function computeIntentScore(input: {
  pageBehavior?: { pricingPageViews?: number; cartAbandoned?: boolean; reviewViews?: number };
  source?: { isAdvertised?: boolean; isReturning?: boolean };
  history?: { hadRefund?: boolean; isHighFreq?: boolean };
  conversation?: { positiveSentiment?: boolean; decisionMaking?: boolean };
  profile?: { isVip?: boolean };
}): number {
  let score = 30;
  const b = input.pageBehavior ?? {};
  if (b.pricingPageViews && b.pricingPageViews > 2) score += 15;
  if (b.cartAbandoned) score += 10;
  if (b.reviewViews && b.reviewViews > 3) score += 5;
  const s = input.source ?? {};
  if (s.isAdvertised) score += 5;
  if (s.isReturning) score += 10;
  const h = input.history ?? {};
  if (h.isHighFreq) score += 10;
  if (h.hadRefund) score -= 5;
  const c = input.conversation ?? {};
  if (c.positiveSentiment) score += 10;
  if (c.decisionMaking) score += 15;
  const p = input.profile ?? {};
  if (p.isVip) score += 5;
  return Math.max(0, Math.min(100, score));
}

// ----- 8. RAG export -----
export { searchKb, composeKbContext };

// ----- 9. Work order summary -----
export async function summarizeForWorkOrder(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  conversationId: string,
  history: ConversationTurn[],
): Promise<{ title: string; category: string; priority: string; summary: string; suggested_action: string }> {
  const res = await gateway.chat({
    organizationId,
    module: 'workorder_summary',
    conversationId,
    promptId: 'workorder_summary.v1',
    messages: history.map((h) => ({ role: h.role, content: h.content })),
    maxTokens: 400,
    temperature: 0.3,
  });
  try {
    const m = res.text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
  } catch {
    // ignore
  }
  return { title: '客户咨询', category: 'general', priority: 'normal', summary: '', suggested_action: '' };
}

// ----- 10. NL → SQL -----
const ALLOWED_TABLES_FOR_NL2SQL = [
  'organizations', 'workspaces', 'users', 'conversations', 'messages',
  'visitors', 'channels', 'skill_groups', 'kb_articles', 'work_orders',
  'subscriptions', 'usage_meters', 'invoices',
];

const NL_SCHEMA_HINT = `Available tables (and key columns):
  conversations(id, organization_id, status, priority, rating, started_at, last_message_at, channel_id)
  messages(id, organization_id, conversation_id, direction, type, created_at)
  visitors(id, organization_id, country, locale, intent_score, last_seen_at)
  users(id, organization_id, name, role, status)
  channels(id, organization_id, type, name)
  kb_articles(id, organization_id, title, hit_count)
  work_orders(id, organization_id, status, priority, created_at)
  subscriptions(id, organization_id, plan, seats, status)
  usage_meters(id, organization_id, metric, period, value)`;

export async function nlToSql(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  question: string,
): Promise<{ sql: string; explanation: string; rows: unknown[]; viz: string }> {
  const res = await gateway.chat({
    organizationId,
    module: 'nl2sql',
    promptId: 'nl2sql.v1',
    promptContext: { schema: NL_SCHEMA_HINT, organizationId },
    messages: [{ role: 'user', content: question }],
    maxTokens: 800,
    temperature: 0.2,
  });
  let parsed: { sql: string; explanation: string; viz: string };
  try {
    const m = res.text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('no JSON');
    parsed = JSON.parse(m[0]);
  } catch {
    return { sql: '', explanation: '无法理解问题', rows: [], viz: 'number' };
  }
  let safe: string;
  try {
    safe = sanitizeNlSql(parsed.sql, organizationId);
  } catch (e) {
    return { sql: parsed.sql, explanation: `安全策略拦截：${(e as Error).message}`, rows: [], viz: 'number' };
  }
  try {
    const rows = (await prisma.$queryRawUnsafe(safe)) as unknown[];
    return { sql: safe, explanation: parsed.explanation, rows, viz: parsed.viz ?? 'table' };
  } catch (e) {
    return { sql: safe, explanation: `SQL 执行失败：${(e as Error).message}`, rows: [], viz: 'table' };
  }
}

// ----- 11. Anti-AI-talk: humanize -----
export async function humanizeResponse(
  prisma: PrismaClient,
  gateway: AIGateway,
  organizationId: string,
  text: string,
): Promise<{ text: string; burstiness: number; aiTalkFlags: string[] }> {
  const flags = detectAITalk(text);
  if (flags.length === 0 && burstinessScore(text) > 30) {
    return { text, burstiness: burstinessScore(text), aiTalkFlags: [] };
  }
  const res = await gateway.chat({
    organizationId,
    module: 'humanize',
    promptId: 'humanize.v1',
    messages: [{ role: 'user', content: text }],
    maxTokens: Math.max(200, text.length * 2),
    temperature: 0.7,
  });
  return {
    text: res.text,
    burstiness: burstinessScore(res.text),
    aiTalkFlags: detectAITalk(res.text),
  };
}

/** Available tables — exposed for query whitelist in NL2SQL frontend. */
export const NL2SQL_ALLOWED_TABLES = ALLOWED_TABLES_FOR_NL2SQL;
