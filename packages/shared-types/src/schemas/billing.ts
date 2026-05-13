import { z } from 'zod';

export const PlanEnum = z.enum(['free', 'starter', 'standard', 'enterprise', 'flagship', 'self_hosted']);

export const PlanConfig = {
  free: {
    name: '永久免费版',
    seats: 2,
    aiMessagesPerMonth: 100,
    channelLimit: 1,
    pricePerSeatYearly: 0,
    overageCnyPerAiMessage: null,
    watermark: true,
    features: ['basic_messaging', '1_knowledge_base'],
    retentionDays: 30,
  },
  starter: {
    name: '入门版',
    seats: 10,
    aiMessagesPerMonth: 2000,
    channelLimit: 10,
    pricePerSeatYearly: 600,
    overageCnyPerAiMessage: 0.1,
    watermark: false,
    features: ['all_channels', 'no_watermark', 'basic_reports'],
    retentionDays: 365,
  },
  standard: {
    name: '标准版',
    seats: 50,
    aiMessagesPerMonth: 10000,
    channelLimit: 999,
    pricePerSeatYearly: 1500,
    overageCnyPerAiMessage: 0.08,
    watermark: false,
    features: ['copilot', 'bot', 'translate', 'cobrowse', 'advanced_reports'],
    retentionDays: 730,
  },
  enterprise: {
    name: '企业版',
    seats: 99999,
    aiMessagesPerMonth: 50000,
    channelLimit: 999,
    pricePerSeatYearly: 3500,
    overageCnyPerAiMessage: 0.05,
    watermark: false,
    features: ['sso', 'ip_allowlist', 'nl2sql', 'audit_log', 'all_integrations'],
    retentionDays: 1095,
  },
  flagship: {
    name: '旗舰版',
    seats: 99999,
    aiMessagesPerMonth: 999999,
    channelLimit: 999,
    pricePerSeatYearly: -1,
    overageCnyPerAiMessage: -1,
    watermark: false,
    features: ['e2e_encryption', 'dedicated_pod', 'sla_999', 'private_ai'],
    retentionDays: 3650,
  },
  self_hosted: {
    name: '私有化',
    seats: 99999,
    aiMessagesPerMonth: 999999999,
    channelLimit: 999,
    pricePerSeatYearly: -1,
    overageCnyPerAiMessage: -1,
    watermark: false,
    features: ['on_prem', 'creditech', 'vpc', 'sla_9995'],
    retentionDays: 36500,
  },
} as const;

export const ChangePlanSchema = z.object({
  plan: PlanEnum,
  seats: z.number().int().min(1).max(99999),
});

export type Plan = z.infer<typeof PlanEnum>;
export type ChangePlanInput = z.infer<typeof ChangePlanSchema>;
