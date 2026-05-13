import { z } from 'zod';

export const ChannelTypeEnum = z.enum([
  'web_widget',
  'wechat_official',
  'wecom',
  'wechat_mp',
  'wechat_video',
  'douyin',
  'douyin_shop',
  'xiaohongshu',
  'kuaishou',
  'telegram',
  'whatsapp',
  'messenger',
  'instagram',
  'imessage',
  'line',
  'email',
  'app_ios',
  'app_android',
  'app_rn',
  'app_flutter',
  'sms',
  'x_twitter',
  'discord',
]);

export const ChannelConfigSchema = z.object({
  name: z.string().min(1).max(120),
  type: ChannelTypeEnum,
  workspaceId: z.string().uuid().optional(),
  credentials: z.record(z.unknown()).optional(),
  config: z.record(z.unknown()).optional(),
});

export type ChannelType = z.infer<typeof ChannelTypeEnum>;
export type ChannelConfigInput = z.infer<typeof ChannelConfigSchema>;

export interface NormalizedInbound {
  channelType: ChannelType;
  channelId?: string;
  externalConversationId?: string;
  externalMessageId: string;
  externalUserId: string;
  name?: string;
  email?: string;
  phone?: string;
  text?: string;
  attachments?: { url: string; filename?: string; contentType?: string; sizeBytes?: number }[];
  locale?: string;
  raw?: unknown;
  receivedAt: Date;
}
