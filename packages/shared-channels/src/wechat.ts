import { createHash } from 'node:crypto';
import { XMLParser, XMLBuilder } from 'fast-xml-parser';
import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { NormalizedInbound } from '@cs/shared-types';

const xmlParser = new XMLParser({ ignoreAttributes: false });
const xmlBuilder = new XMLBuilder({ ignoreAttributes: false });

interface WechatTextMessage {
  ToUserName: string;
  FromUserName: string;
  CreateTime: string;
  MsgType: string;
  Content?: string;
  MsgId: string;
  PicUrl?: string;
  MediaId?: string;
}

export const wechatAdapter: ChannelAdapter = {
  channel: 'wechat_official',
  name: '微信公众号',
  async verifyWebhook(req, credentials) {
    const { signature, timestamp, nonce } = req.query ?? {};
    const token = credentials['token'] || process.env.WECHAT_TOKEN;
    if (!token || !signature || !timestamp || !nonce) return false;
    const sorted = [token, timestamp, nonce].sort().join('');
    const hash = createHash('sha1').update(sorted).digest('hex');
    return hash === signature;
  },
  async receive(raw): Promise<NormalizedInbound | null> {
    let msg: WechatTextMessage;
    if (typeof raw === 'string') {
      msg = xmlParser.parse(raw).xml as WechatTextMessage;
    } else {
      msg = (raw as { xml?: WechatTextMessage }).xml ?? (raw as WechatTextMessage);
    }
    if (!msg.MsgId) return null;
    return {
      channelType: 'wechat_official',
      externalMessageId: String(msg.MsgId),
      externalUserId: msg.FromUserName,
      externalConversationId: msg.FromUserName,
      text: msg.Content,
      raw,
      receivedAt: new Date(Number(msg.CreateTime) * 1000),
    };
  },
  async send(msg: OutboundPayload): Promise<DeliveryResult> {
    const accessToken = msg.credentials['access_token'];
    if (!accessToken) return { ok: false, error: 'No access_token (will use sync XML response in dev)' };
    try {
      const res = await fetch(
        `https://api.weixin.qq.com/cgi-bin/message/custom/send?access_token=${accessToken}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            touser: msg.recipientId,
            msgtype: 'text',
            text: { content: msg.text ?? '' },
          }),
        },
      );
      const json = (await res.json()) as { errcode?: number; errmsg?: string };
      if (json.errcode && json.errcode !== 0) return { ok: false, error: json.errmsg };
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  async validateCredentials(creds) {
    return Boolean(creds['app_id'] && creds['app_secret']);
  },
};

/**
 * Build XML for the synchronous reply when WeChat hits the webhook.
 */
export function buildWechatReplyXml(toUser: string, fromUser: string, content: string): string {
  return xmlBuilder.build({
    xml: {
      ToUserName: toUser,
      FromUserName: fromUser,
      CreateTime: Math.floor(Date.now() / 1000),
      MsgType: 'text',
      Content: content,
    },
  });
}
