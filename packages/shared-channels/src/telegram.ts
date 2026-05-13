import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from: { id: number; is_bot: boolean; first_name: string; last_name?: string; username?: string; language_code?: string };
    chat: { id: number; type: string };
    date: number;
    text?: string;
    photo?: { file_id: string; file_unique_id: string; file_size?: number }[];
    document?: { file_id: string; file_name: string; mime_type?: string; file_size?: number };
  };
}

export const telegramAdapter: ChannelAdapter = {
  channel: 'telegram',
  name: 'Telegram Bot',
  async receive(raw): Promise<NormalizedInbound | null> {
    const u = raw as TelegramUpdate;
    if (!u.message) return null;
    const m = u.message;
    return {
      channelType: 'telegram',
      externalMessageId: String(m.message_id),
      externalUserId: String(m.from.id),
      externalConversationId: String(m.chat.id),
      name: [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') || m.from.username || `tg_${m.from.id}`,
      text: m.text,
      locale: m.from.language_code,
      raw,
      receivedAt: new Date(m.date * 1000),
    };
  },
  async send(msg: OutboundPayload): Promise<DeliveryResult> {
    const token = msg.credentials['bot_token'] || process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return { ok: false, error: 'No bot token configured' };
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: msg.recipientId,
          text: msg.text ?? '',
        }),
      });
      const json = (await res.json()) as { ok: boolean; result?: { message_id: number }; description?: string };
      if (!json.ok) return { ok: false, error: json.description };
      return { ok: true, externalMessageId: String(json.result?.message_id ?? '') };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  async validateCredentials(creds) {
    if (!creds['bot_token']) return false;
    try {
      const res = await fetch(`https://api.telegram.org/bot${creds['bot_token']}/getMe`);
      const json = (await res.json()) as { ok: boolean };
      return json.ok;
    } catch {
      return false;
    }
  },
};
