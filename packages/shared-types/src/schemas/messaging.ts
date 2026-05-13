import { z } from 'zod';

export const MessageTypeEnum = z.enum([
  'text',
  'rich_text',
  'image',
  'file',
  'audio',
  'video',
  'video_call',
  'cobrowse',
  'emoji',
  'card',
  'rating',
  'form',
  'system',
  'payment',
  'ai_suggestion',
  'internal_note',
  'translation',
]);

export const AttachmentSchema = z.object({
  id: z.string(),
  filename: z.string(),
  contentType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  url: z.string().url(),
  thumbnailUrl: z.string().url().optional(),
  durationSec: z.number().optional(),
});

export const CardSchema = z.object({
  kind: z.enum(['product', 'order', 'form', 'article']),
  title: z.string(),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  price: z.string().optional(),
  fields: z.array(z.object({ key: z.string(), label: z.string(), value: z.string() })).optional(),
  buttons: z.array(z.object({ label: z.string(), action: z.string(), url: z.string().url().optional() })).optional(),
});

export const SendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  type: MessageTypeEnum.default('text'),
  content: z.string().max(20000).optional(),
  attachments: z.array(AttachmentSchema).max(10).optional(),
  card: CardSchema.optional(),
  clientMessageId: z.string().max(64).optional(),
  isInternal: z.boolean().optional(),
});

export type SendMessageInput = z.infer<typeof SendMessageSchema>;
export type MessageType = z.infer<typeof MessageTypeEnum>;
export type Attachment = z.infer<typeof AttachmentSchema>;
export type Card = z.infer<typeof CardSchema>;

export interface WireMessage {
  id: string;
  conversationId: string;
  organizationId: string;
  direction: 'inbound' | 'outbound' | 'internal';
  type: MessageType;
  content: string;
  contentTranslated?: Record<string, string>;
  attachments?: Attachment[];
  card?: Card;
  senderUserId?: string;
  senderVisitorId?: string;
  senderName?: string;
  senderAvatarUrl?: string;
  sequence: number;
  emotionDetected?: string;
  intentDetected?: string;
  aiGenerated?: boolean;
  createdAt: string;
  deliveredAt?: string;
  readAt?: string;
}

export interface WireEvent {
  type:
    | 'message:new'
    | 'message:edit'
    | 'message:delete'
    | 'message:read'
    | 'conversation:created'
    | 'conversation:assigned'
    | 'conversation:status'
    | 'conversation:typing'
    | 'presence:update'
    | 'copilot:suggestions'
    | 'translation:ready'
    | 'qc:alert'
    | 'intent:high'
    | 'cobrowse:request'
    | 'cobrowse:event'
    | 'system:notice';
  payload: unknown;
  ts: number;
}
