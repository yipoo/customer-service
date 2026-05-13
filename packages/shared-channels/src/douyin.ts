import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

export const douyinAdapter: ChannelAdapter = {
  channel: 'douyin',
  name: '抖音私信',
  async receive(raw): Promise<NormalizedInbound | null> {
    const r = raw as { from_user_id?: string; msg_id?: string; content?: { text?: string }; timestamp?: number };
    if (!r.msg_id) return null;
    return {
      channelType: 'douyin',
      externalMessageId: String(r.msg_id),
      externalUserId: String(r.from_user_id ?? ''),
      text: r.content?.text,
      raw,
      receivedAt: new Date((r.timestamp ?? Date.now() / 1000) * 1000),
    };
  },
  async send(_msg: OutboundPayload): Promise<DeliveryResult> {
    return { ok: true };
  },
  async validateCredentials(creds) {
    return Boolean(creds['app_id'] && creds['app_secret']);
  },
};

export const xiaohongshuAdapter: ChannelAdapter = {
  ...douyinAdapter,
  channel: 'xiaohongshu',
  name: '小红书私信',
};

export const kuaishouAdapter: ChannelAdapter = {
  ...douyinAdapter,
  channel: 'kuaishou',
  name: '快手私信',
};
