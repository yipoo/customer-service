import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

export const wecomAdapter: ChannelAdapter = {
  channel: 'wecom',
  name: '企业微信',
  async receive(raw): Promise<NormalizedInbound | null> {
    const m = raw as { FromUserName?: string; Content?: string; MsgId?: string; CreateTime?: number };
    if (!m?.MsgId) return null;
    return {
      channelType: 'wecom',
      externalMessageId: String(m.MsgId),
      externalUserId: m.FromUserName ?? '',
      text: m.Content,
      raw,
      receivedAt: new Date(Number(m.CreateTime ?? Date.now() / 1000) * 1000),
    };
  },
  async send(msg: OutboundPayload): Promise<DeliveryResult> {
    // Mock: 真实实现需要企业微信 access_token + corpsecret
    if (!msg.credentials['corp_secret']) return { ok: false, error: 'mock-mode' };
    return { ok: true };
  },
  async validateCredentials(creds) {
    return Boolean(creds['corp_id'] && creds['corp_secret']);
  },
};
