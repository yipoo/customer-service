import { z } from 'zod';

export const ConversationStatusEnum = z.enum([
  'pending',
  'queued',
  'active',
  'resolved',
  'closed',
  'abandoned',
]);

export const ConversationPriorityEnum = z.enum(['low', 'normal', 'high', 'urgent']);

export const CreateConversationSchema = z.object({
  channelType: z.enum(['web_widget', 'wechat_official', 'wecom', 'telegram', 'whatsapp', 'email']),
  channelId: z.string().uuid().optional(),
  visitor: z
    .object({
      externalId: z.string().max(200).optional(),
      email: z.string().email().optional(),
      phone: z.string().max(30).optional(),
      name: z.string().max(200).optional(),
      locale: z.string().max(10).optional(),
      fromUrl: z.string().url().optional(),
      referrer: z.string().url().optional(),
      customAttrs: z.record(z.unknown()).optional(),
    })
    .optional(),
  subject: z.string().max(200).optional(),
});

export const AssignConversationSchema = z.object({
  conversationId: z.string().uuid(),
  userId: z.string().uuid().optional(),
  skillGroupId: z.string().uuid().optional(),
  reason: z.enum(['manual', 'auto_route', 'transfer', 'invite', 'last_agent']).default('manual'),
  note: z.string().max(500).optional(),
});

export const RateConversationSchema = z.object({
  conversationId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  tags: z.array(z.string().max(40)).max(10).optional(),
  feedback: z.string().max(1000).optional(),
});

export type CreateConversationInput = z.infer<typeof CreateConversationSchema>;
export type AssignConversationInput = z.infer<typeof AssignConversationSchema>;
export type RateConversationInput = z.infer<typeof RateConversationSchema>;
