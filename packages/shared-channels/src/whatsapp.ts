import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

interface WhatsAppEntry {
  entry: {
    changes: {
      value: {
        messages?: {
          id: string;
          from: string;
          timestamp: string;
          type: string;
          text?: { body: string };
        }[];
        contacts?: { profile: { name: string }; wa_id: string }[];
      };
    }[];
  }[];
}

export const whatsappAdapter: ChannelAdapter = {
  channel: 'whatsapp',
  name: 'WhatsApp Business',
  async verifyWebhook(req, credentials) {
    const verifyToken = credentials['verify_token'] || process.env.WHATSAPP_VERIFY_TOKEN || '';
    const token = req.query?.['hub.verify_token'];
    return Boolean(verifyToken) && token === verifyToken;
  },
  async receive(raw): Promise<NormalizedInbound | null> {
    const w = raw as WhatsAppEntry;
    const message = w.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (!message) return null;
    const contact = w.entry?.[0]?.changes?.[0]?.value?.contacts?.[0];
    return {
      channelType: 'whatsapp',
      externalMessageId: message.id,
      externalUserId: message.from,
      text: message.text?.body,
      name: contact?.profile.name,
      raw,
      receivedAt: new Date(Number(message.timestamp) * 1000),
    };
  },
  async send(msg: OutboundPayload): Promise<DeliveryResult> {
    const phoneId = msg.credentials['phone_id'] || process.env.WHATSAPP_PHONE_ID;
    const token = msg.credentials['token'] || process.env.WHATSAPP_TOKEN;
    if (!phoneId || !token) return { ok: false, error: 'WhatsApp creds missing (mock)' };
    try {
      const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: msg.recipientId,
          type: 'text',
          text: { body: msg.text ?? '' },
        }),
      });
      if (!res.ok) return { ok: false, error: `${res.status}` };
      const json = (await res.json()) as { messages?: { id: string }[] };
      return { ok: true, externalMessageId: json.messages?.[0]?.id };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  async validateCredentials(creds) {
    return Boolean(creds['phone_id'] && creds['token']);
  },
};
