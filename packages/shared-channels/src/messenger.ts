import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

export const messengerAdapter: ChannelAdapter = {
  channel: 'messenger',
  name: 'Facebook Messenger',
  async receive(raw): Promise<NormalizedInbound | null> {
    const r = raw as { entry?: { messaging?: { sender: { id: string }; message: { mid: string; text?: string }; timestamp: number }[] }[] };
    const m = r.entry?.[0]?.messaging?.[0];
    if (!m) return null;
    return {
      channelType: 'messenger',
      externalMessageId: m.message.mid,
      externalUserId: m.sender.id,
      text: m.message.text,
      raw,
      receivedAt: new Date(m.timestamp),
    };
  },
  async send(msg: OutboundPayload): Promise<DeliveryResult> {
    const token = msg.credentials['page_token'];
    if (!token) return { ok: false, error: 'mock' };
    try {
      const res = await fetch(`https://graph.facebook.com/v18.0/me/messages?access_token=${token}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: msg.recipientId },
          message: { text: msg.text },
        }),
      });
      return { ok: res.ok };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  async validateCredentials(creds) {
    return Boolean(creds['page_token'] && creds['page_id']);
  },
};

export const instagramAdapter: ChannelAdapter = {
  channel: 'instagram',
  name: 'Instagram DM',
  async receive(raw) {
    // Instagram inbound shares the Messenger schema
    return messengerAdapter.receive(raw, { credentials: {} }).then((r) =>
      r ? { ...r, channelType: 'instagram' as const } : null,
    );
  },
  async send(msg) {
    return messengerAdapter.send(msg);
  },
  async validateCredentials(creds) {
    return messengerAdapter.validateCredentials(creds);
  },
};
