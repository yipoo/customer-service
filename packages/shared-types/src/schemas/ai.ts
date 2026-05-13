import { z } from 'zod';

export const AIModuleEnum = z.enum([
  'bot',
  'copilot',
  'translate',
  'qc',
  'intent',
  'emotion',
  'rag',
  'workorder_summary',
  'nl2sql',
  'rewrite',
  'humanize',
]);

export const AIChatTurnSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
});

export const AIToolSchema = z.object({
  name: z.string(),
  description: z.string(),
  inputSchema: z.record(z.unknown()),
});

export const AIRequestSchema = z.object({
  module: AIModuleEnum,
  conversationId: z.string().uuid().optional(),
  messages: z.array(AIChatTurnSchema).max(50),
  tools: z.array(AIToolSchema).optional(),
  maxTokens: z.number().int().min(1).max(8192).default(1024),
  temperature: z.number().min(0).max(2).default(0.7),
  streaming: z.boolean().default(false),
  metadata: z.record(z.unknown()).optional(),
});

export const TranslateRequestSchema = z.object({
  text: z.string().min(1).max(20000),
  sourceLang: z.string().optional(),
  targetLang: z.string(),
  glossary: z.record(z.string()).optional(),
  style: z.enum(['formal', 'friendly', 'business', 'sales']).default('friendly'),
  conversationId: z.string().uuid().optional(),
});

export const CopilotSuggestionSchema = z.object({
  conversationId: z.string().uuid(),
  count: z.number().int().min(1).max(5).default(3),
  draft: z.string().optional(),
  mode: z.enum(['suggest', 'rewrite', 'translate', 'shorten', 'soften', 'empathize']).default('suggest'),
});

export type AIModule = z.infer<typeof AIModuleEnum>;
export type AIRequest = z.infer<typeof AIRequestSchema>;
export type TranslateRequest = z.infer<typeof TranslateRequestSchema>;
export type CopilotSuggestionRequest = z.infer<typeof CopilotSuggestionSchema>;
export type AIChatTurn = z.infer<typeof AIChatTurnSchema>;

export interface AIResponse {
  text: string;
  module: AIModule;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheHit: boolean;
  durationMs: number;
  toolCalls?: { name: string; input: Record<string, unknown> }[];
  finishReason?: string;
}
