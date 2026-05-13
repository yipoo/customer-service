import { withTenant, type PrismaClient } from '@cs/shared-db';
import type { AIChatTurn, AIModule, AIResponse } from '@cs/shared-types';
import { AnthropicProvider, MockProvider, OpenAICompatProvider, type AIProvider } from './providers';
import { getPrompt } from './prompts';
import { sanitizeAiInput, detectAITalk } from './guards';

interface CallOptions {
  organizationId: string;
  module: AIModule;
  promptId?: string;
  promptContext?: Record<string, unknown>;
  messages: AIChatTurn[];
  modelHint?: string;
  maxTokens?: number;
  temperature?: number;
  tools?: { name: string; description: string; inputSchema: Record<string, unknown> }[];
  conversationId?: string;
  metadata?: Record<string, unknown>;
}

export interface GatewayConfig {
  /** Force mock mode regardless of API keys. */
  mockMode?: boolean;
  /** Default model when none specified. */
  defaultModel?: string;
  /** Fallback chain when primary fails. */
  fallbackChain?: string[];
}

const cache = new Map<string, { value: AIResponse; expiresAt: number }>();

function cacheKey(opts: CallOptions): string {
  const last = opts.messages[opts.messages.length - 1]?.content ?? '';
  return `${opts.module}:${opts.modelHint ?? ''}:${last.slice(0, 200)}`;
}

export class AIGateway {
  private providers: Record<string, AIProvider>;

  constructor(private prisma: PrismaClient, private config: GatewayConfig = {}) {
    // Mock mode:
    //  - 'true'  → always mock
    //  - 'auto'  (default) → mock only if NO provider key is configured
    //  - 'false' → never mock (errors if no key)
    const modeRaw = (config.mockMode === true ? 'true' : config.mockMode === false ? 'false' : process.env.AI_MOCK_MODE ?? 'auto').toLowerCase();
    const hasAnyKey =
      !!process.env.QWEN_API_KEY ||
      !!process.env.ANTHROPIC_API_KEY ||
      !!process.env.OPENAI_API_KEY ||
      !!process.env.DEEPSEEK_API_KEY;
    const mock = modeRaw === 'true' || (modeRaw === 'auto' && !hasAnyKey);

    if (mock) {
      const m = new MockProvider();
      this.providers = { anthropic: m, openai: m, deepseek: m, qwen: m, mock: m } as Record<string, AIProvider>;
    } else {
      this.providers = {
        qwen: new OpenAICompatProvider(
          'qwen',
          'https://dashscope.aliyuncs.com/compatible-mode/v1',
          process.env.QWEN_API_KEY ?? '',
          // Qwen3 series + commercial-tier
          ['qwen-plus', 'qwen-turbo', 'qwen-max', 'qwen3-32b', 'qwen3-235b-a22b-instruct', 'qwen-long'],
        ),
        anthropic: new AnthropicProvider(),
        openai: new OpenAICompatProvider('openai', 'https://api.openai.com/v1', process.env.OPENAI_API_KEY ?? '', [
          'gpt-4o',
          'gpt-4o-mini',
        ]),
        deepseek: new OpenAICompatProvider('deepseek', 'https://api.deepseek.com', process.env.DEEPSEEK_API_KEY ?? '', [
          'deepseek-chat',
          'deepseek-coder',
        ]),
        mock: new MockProvider(),
      };
    }
  }

  private async resolveConfig(orgId: string, module: AIModule) {
    try {
      const cfg = await this.prisma.aIConfig.findFirst({
        where: { organizationId: orgId, module, isActive: true },
        orderBy: { isDefault: 'desc' },
      });
      if (cfg) {
        return {
          provider: cfg.modelProvider,
          model: cfg.modelName,
          systemPrompt: cfg.systemPrompt ?? '',
          parameters: (cfg.parameters as Record<string, unknown>) ?? {},
        };
      }
    } catch {
      // table may not exist yet during init
    }
    return {
      provider: process.env.AI_DEFAULT_PROVIDER ?? 'qwen',
      model: this.config.defaultModel ?? process.env.AI_DEFAULT_MODEL ?? 'qwen-plus',
      systemPrompt: '',
      parameters: {},
    };
  }

  async chat(opts: CallOptions): Promise<AIResponse> {
    const start = Date.now();
    const cfg = await this.resolveConfig(opts.organizationId, opts.module);
    const provider = this.providers[cfg.provider] ?? this.providers['mock']!;
    const sanitizedMessages = opts.messages.map((m) => ({ ...m, content: sanitizeAiInput(m.content) }));

    // Cache short prompts for 5 minutes
    const ck = cacheKey({ ...opts, messages: sanitizedMessages });
    const cached = cache.get(ck);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.value, cacheHit: true };
    }

    let systemPrompt = cfg.systemPrompt;
    if (opts.promptId) {
      try {
        const tpl = getPrompt(opts.promptId);
        systemPrompt = tpl.render(opts.promptContext ?? {});
      } catch (e) {
        // unknown prompt — fall back to config systemPrompt
      }
    }

    const model = opts.modelHint ?? cfg.model;
    let response: AIResponse;
    try {
      response = await provider.call({
        module: opts.module,
        model,
        messages: sanitizedMessages,
        systemPrompt,
        maxTokens: opts.maxTokens,
        temperature: opts.temperature,
        tools: opts.tools,
      });
    } catch (err) {
      // Fall back to mock provider on failure
      response = await this.providers['mock']!.call({
        module: opts.module,
        model: 'mock-fallback',
        messages: sanitizedMessages,
        systemPrompt,
        maxTokens: opts.maxTokens,
        temperature: opts.temperature,
      });
      response.finishReason = 'fallback';
    }

    cache.set(ck, { value: response, expiresAt: Date.now() + 5 * 60_000 });
    // Trim cache
    if (cache.size > 1000) {
      const oldest = [...cache.entries()].sort((a, b) => a[1].expiresAt - b[1].expiresAt)[0]?.[0];
      if (oldest) cache.delete(oldest);
    }

    // Persist usage (wrap in tenant context — upsert's where uses a composite
    // unique key which the RLS middleware can't see organizationId in directly).
    try {
      const cost = computeCost(model, response.inputTokens, response.outputTokens);
      await withTenant(
        { organizationId: opts.organizationId, isPlatformAdmin: true },
        async () => {
          await this.prisma.aISession.create({
            data: {
              organizationId: opts.organizationId,
              conversationId: opts.conversationId,
              module: opts.module,
              modelUsed: model,
              inputTokens: response.inputTokens,
              outputTokens: response.outputTokens,
              cacheHit: response.cacheHit,
              cost,
              durationMs: response.durationMs,
              status: response.finishReason === 'fallback' ? 'fallback' : 'success',
              request: { promptId: opts.promptId, lastMsg: sanitizedMessages[sanitizedMessages.length - 1]?.content?.slice(0, 200) } as never,
              response: { text: response.text.slice(0, 500), toolCalls: response.toolCalls } as never,
            },
          });

          const period = new Date().toISOString().slice(0, 7);
          await this.prisma.usageMeter.upsert({
            where: { organizationId_metric_period: { organizationId: opts.organizationId, metric: 'ai_messages', period } },
            update: { value: { increment: 1 } as never },
            create: { organizationId: opts.organizationId, metric: 'ai_messages', period, value: 1 },
          });
        },
      );
    } catch (err) {
      // log but don't fail the call
      console.warn('[ai-gateway] failed to persist session:', err);
    }

    // Bot output: check for AI-talk and silently humanize if detected
    if (opts.module === 'bot') {
      const violations = detectAITalk(response.text);
      if (violations.length > 0) {
        response.text = response.text
          .replace(/我是您的智能助手[，。、:：]?/g, '')
          .replace(/作为(?:一个)?(?:智能)?(?:AI|助手|机器人)[，。、:：]?/g, '')
          .replace(/请问还有什么(?:我)?可以帮您的吗[？?]?/g, '')
          .trim();
      }
    }

    // Total duration recorded
    void start;
    return response;
  }

  async embed(orgId: string, text: string): Promise<number[]> {
    const cfg = await this.resolveConfig(orgId, 'rag');
    const provider = this.providers[cfg.provider] ?? this.providers['mock']!;
    if (provider.embed) return provider.embed(text);
    return this.providers['mock']!.embed!(text);
  }
}

/** Cost in CNY per 1M tokens, rough estimate. */
const COST_TABLE: Record<string, { in: number; out: number }> = {
  // Qwen (DashScope) — 阿里云官方报价（CNY / 1M token, 截至 2026-05）
  'qwen-plus': { in: 0.8, out: 2 },
  'qwen-turbo': { in: 0.3, out: 0.6 },
  'qwen-max': { in: 20, out: 60 },
  'qwen-long': { in: 0.5, out: 2 },
  'qwen3-32b': { in: 0.5, out: 1.5 },
  'qwen3-235b-a22b-instruct': { in: 2, out: 8 },
  // Anthropic / OpenAI (估算 CNY)
  'claude-opus-4-7': { in: 15, out: 75 },
  'claude-sonnet-4-6': { in: 3, out: 15 },
  'claude-haiku-4-5-20251001': { in: 0.8, out: 4 },
  'gpt-4o': { in: 2.5, out: 10 },
  'gpt-4o-mini': { in: 0.15, out: 0.6 },
  'deepseek-chat': { in: 0.14, out: 0.28 },
};

function computeCost(model: string, inTok: number, outTok: number): number {
  const t = COST_TABLE[model] ?? { in: 0.5, out: 1 };
  return Number(((inTok / 1_000_000) * t.in + (outTok / 1_000_000) * t.out).toFixed(6));
}
