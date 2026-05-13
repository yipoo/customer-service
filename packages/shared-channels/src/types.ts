import type { ChannelType, NormalizedInbound } from '@cs/shared-types';

export interface DeliveryResult {
  ok: boolean;
  externalMessageId?: string;
  error?: string;
}

export interface OutboundPayload {
  externalChannelId: string;
  recipientId: string;
  text?: string;
  attachments?: { url: string; filename?: string; contentType?: string }[];
  card?: { title: string; description?: string; imageUrl?: string; buttons?: { label: string; url?: string }[] };
  credentials: Record<string, string>;
  config?: Record<string, unknown>;
}

export interface ChannelAdapter {
  channel: ChannelType;
  name: string;
  receive(rawPayload: unknown, ctx: { credentials: Record<string, string>; config?: Record<string, unknown> }): Promise<NormalizedInbound | null>;
  send(msg: OutboundPayload): Promise<DeliveryResult>;
  validateCredentials(credentials: Record<string, string>): Promise<boolean>;
  verifyWebhook?(req: { headers: Record<string, string>; rawBody: string; query?: Record<string, string> }, credentials: Record<string, string>): Promise<boolean>;
}
