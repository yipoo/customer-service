import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

interface WidgetPayload {
  visitorId: string;
  email?: string;
  name?: string;
  text?: string;
  attachments?: { url: string; filename: string; contentType: string; sizeBytes?: number }[];
  conversationId?: string;
  messageId: string;
  locale?: string;
  pageUrl?: string;
}

/**
 * Web widget "adapter" — internal channel, no external API. Used to normalize widget POSTs.
 */
export const webWidgetAdapter: ChannelAdapter = {
  channel: 'web_widget',
  name: 'Web Widget',
  async receive(raw): Promise<NormalizedInbound | null> {
    const p = raw as WidgetPayload;
    if (!p?.visitorId || !p.messageId) return null;
    return {
      channelType: 'web_widget',
      externalConversationId: p.conversationId,
      externalMessageId: p.messageId,
      externalUserId: p.visitorId,
      name: p.name,
      email: p.email,
      text: p.text,
      attachments: p.attachments,
      locale: p.locale,
      raw,
      receivedAt: new Date(),
    };
  },
  async send(_msg: OutboundPayload): Promise<DeliveryResult> {
    // delivery happens via realtime gateway, not external API
    return { ok: true, externalMessageId: crypto.randomUUID() };
  },
  async validateCredentials() {
    return true;
  },
};
