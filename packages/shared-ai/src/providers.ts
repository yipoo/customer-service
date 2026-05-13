import type { AIChatTurn, AIResponse, AIModule } from '@cs/shared-types';

export interface ProviderCallParams {
  module: AIModule;
  model: string;
  messages: AIChatTurn[];
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
  tools?: { name: string; description: string; inputSchema: Record<string, unknown> }[];
}

export interface AIProvider {
  name: string;
  models: string[];
  call(params: ProviderCallParams): Promise<AIResponse>;
  embed?(text: string): Promise<number[]>;
}

// -------- Anthropic provider (uses fetch, no SDK to avoid bundle weight) --------

export class AnthropicProvider implements AIProvider {
  name = 'anthropic';
  models = ['claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001'];

  constructor(private apiKey: string = process.env.ANTHROPIC_API_KEY ?? '') {}

  async call(params: ProviderCallParams): Promise<AIResponse> {
    if (!this.apiKey) {
      return mockResponse(params, 'anthropic-mock');
    }
    const t0 = Date.now();
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: params.maxTokens ?? 1024,
        temperature: params.temperature ?? 0.7,
        system: params.systemPrompt
          ? [
              {
                type: 'text',
                text: params.systemPrompt,
                cache_control: { type: 'ephemeral' },
              },
            ]
          : undefined,
        messages: params.messages
          .filter((m) => m.role !== 'system')
          .map((m) => ({ role: m.role, content: m.content })),
        tools: params.tools?.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema,
        })),
      }),
    });
    if (!res.ok) {
      throw new Error(`anthropic: ${res.status} ${await res.text()}`);
    }
    const json = (await res.json()) as {
      content: { type: string; text?: string; name?: string; input?: Record<string, unknown> }[];
      usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number };
      stop_reason: string;
    };
    const text = json.content
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('');
    const toolCalls = json.content
      .filter((c) => c.type === 'tool_use')
      .map((c) => ({ name: c.name ?? '', input: c.input ?? {} }));
    return {
      text,
      module: params.module,
      model: params.model,
      inputTokens: json.usage.input_tokens,
      outputTokens: json.usage.output_tokens,
      cacheHit: (json.usage.cache_read_input_tokens ?? 0) > 0,
      durationMs: Date.now() - t0,
      toolCalls: toolCalls.length ? toolCalls : undefined,
      finishReason: json.stop_reason,
    };
  }

  async embed(text: string): Promise<number[]> {
    // Anthropic has no embeddings; fall back to deterministic mock
    return mockEmbedding(text);
  }
}

// -------- OpenAI / DeepSeek / Qwen compat (Chat Completions API) --------

export class OpenAICompatProvider implements AIProvider {
  name: string;
  models: string[];

  constructor(name: string, private baseUrl: string, private apiKey: string, models: string[]) {
    this.name = name;
    this.models = models;
  }

  async call(params: ProviderCallParams): Promise<AIResponse> {
    if (!this.apiKey) return mockResponse(params, `${this.name}-mock`);
    const t0 = Date.now();
    const messages = [
      ...(params.systemPrompt ? [{ role: 'system' as const, content: params.systemPrompt }] : []),
      ...params.messages,
    ];
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: params.maxTokens,
        temperature: params.temperature,
        messages,
      }),
    });
    if (!res.ok) throw new Error(`${this.name}: ${res.status} ${await res.text()}`);
    const json = (await res.json()) as {
      choices: { message: { content: string }; finish_reason: string }[];
      usage: { prompt_tokens: number; completion_tokens: number };
    };
    return {
      text: json.choices[0]?.message.content ?? '',
      module: params.module,
      model: params.model,
      inputTokens: json.usage.prompt_tokens,
      outputTokens: json.usage.completion_tokens,
      cacheHit: false,
      durationMs: Date.now() - t0,
      finishReason: json.choices[0]?.finish_reason,
    };
  }

  async embed(text: string): Promise<number[]> {
    if (!this.apiKey) return mockEmbedding(text);
    const res = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ model: 'text-embedding-3-small', input: text }),
    });
    if (!res.ok) return mockEmbedding(text);
    const json = (await res.json()) as { data: { embedding: number[] }[] };
    return json.data[0]?.embedding ?? mockEmbedding(text);
  }
}

// -------- Mock provider for offline development --------

export class MockProvider implements AIProvider {
  name = 'mock';
  models = ['mock-small', 'mock-large'];
  async call(params: ProviderCallParams): Promise<AIResponse> {
    return mockResponse(params, 'mock');
  }
  async embed(text: string): Promise<number[]> {
    return mockEmbedding(text);
  }
}

function mockResponse(params: ProviderCallParams, model: string): AIResponse {
  const last = params.messages[params.messages.length - 1]?.content ?? '';
  const lastTrim = last.length > 60 ? last.slice(0, 60) + '…' : last;
  let text = '';
  switch (params.module) {
    case 'bot':
      text = `好的，我来帮您处理。您提到的"${lastTrim}"，我已经在系统中查询了。能否提供您的订单号？`;
      break;
    case 'copilot':
      text = JSON.stringify([
        `好的，我帮您查询，请稍等。`,
        `您好，请问能提供下订单号吗？`,
        `感谢联系，我们正在为您处理。`,
      ]);
      break;
    case 'translate':
      text = `[Translated to ${(params as { metadata?: { targetLang?: string } }).metadata?.targetLang ?? 'en'}] ${last}`;
      break;
    case 'qc':
      text = JSON.stringify({
        score: 85,
        dimensions: { politeness: 85, accuracy: 90, response_speed: 80, resolution: 85, emotion: 85 },
        violations: [],
      });
      break;
    case 'intent':
      text = JSON.stringify({ intent: 'general_query', confidence: 0.8 });
      break;
    case 'emotion':
      text = JSON.stringify({ emotion: 'neutral', score: 0.6 });
      break;
    case 'rag':
      text = `根据知识库内容，针对"${lastTrim}"的回答是：请参考相关帮助文档。`;
      break;
    case 'workorder_summary':
      text = JSON.stringify({
        title: '客户咨询',
        category: 'general',
        priority: 'normal',
        summary: lastTrim,
      });
      break;
    case 'nl2sql':
      text = JSON.stringify({
        sql: 'SELECT 1',
        explanation: '示例返回',
        result: [{ value: 0 }],
      });
      break;
    case 'rewrite':
      text = last.replace(/[，,]/g, '. ');
      break;
    case 'humanize':
      text = last;
      break;
    default:
      text = `[mock] ${lastTrim}`;
  }
  return {
    text,
    module: params.module,
    model,
    inputTokens: Math.ceil(last.length / 4),
    outputTokens: Math.ceil(text.length / 4),
    cacheHit: false,
    durationMs: 50 + Math.random() * 100,
    finishReason: 'end_turn',
  };
}

export function mockEmbedding(text: string): number[] {
  // Deterministic pseudo-embedding for offline RAG: hash chunks to 384 dims
  const dims = 1536;
  const out = new Array(dims).fill(0);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out[(c * 17 + i) % dims] += (c % 13) / 13 - 0.5;
  }
  // L2 normalize
  let n = 0;
  for (const v of out) n += v * v;
  n = Math.sqrt(n) || 1;
  return out.map((v) => v / n);
}
