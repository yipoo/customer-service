import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

interface InboundEmail {
  messageId: string;
  from: string;
  fromName?: string;
  to: string;
  subject?: string;
  text?: string;
  html?: string;
  receivedAt: string;
}

export const emailAdapter: ChannelAdapter = {
  channel: 'email',
  name: '邮件',
  async receive(raw): Promise<NormalizedInbound | null> {
    const e = raw as InboundEmail;
    if (!e?.messageId || !e.from) return null;
    return {
      channelType: 'email',
      externalMessageId: e.messageId,
      externalUserId: e.from,
      email: e.from,
      name: e.fromName,
      text: e.text ?? (e.html ? stripHtml(e.html) : ''),
      raw,
      receivedAt: new Date(e.receivedAt ?? Date.now()),
    };
  },
  async send(msg: OutboundPayload): Promise<DeliveryResult> {
    const apiKey = msg.credentials['resend_key'] || process.env.RESEND_API_KEY;
    const from = msg.credentials['from'] || process.env.EMAIL_FROM || 'no-reply@cs.example.com';
    if (!apiKey) {
      return { ok: true, externalMessageId: `mock-email-${Date.now()}` };
    }
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [msg.recipientId],
          subject: (msg.config as { subject?: string })?.subject ?? '客服回复',
          text: msg.text,
        }),
      });
      if (!res.ok) return { ok: false, error: await res.text() };
      const json = (await res.json()) as { id: string };
      return { ok: true, externalMessageId: json.id };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  async validateCredentials(creds) {
    return Boolean(creds['resend_key'] || process.env.RESEND_API_KEY);
  },
};

function stripHtml(html: string): string {
  return html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}
