import type { ChannelAdapter, DeliveryResult, OutboundPayload } from './types';
import type { ChannelType, NormalizedInbound } from '@cs/shared-types';

function makeAppAdapter(channel: ChannelType, name: string): ChannelAdapter {
  return {
    channel,
    name,
    async receive(raw): Promise<NormalizedInbound | null> {
      const m = raw as { userId: string; deviceId?: string; text?: string; messageId: string };
      if (!m.messageId || !m.userId) return null;
      return {
        channelType: channel,
        externalMessageId: m.messageId,
        externalUserId: m.userId,
        text: m.text,
        raw,
        receivedAt: new Date(),
      };
    },
    async send(_msg: OutboundPayload): Promise<DeliveryResult> {
      // App SDK delivers via realtime gateway / push notification
      return { ok: true };
    },
    async validateCredentials() {
      return true;
    },
  };
}

export const iosSdkAdapter = makeAppAdapter('app_ios', 'iOS SDK');
export const androidSdkAdapter = makeAppAdapter('app_android', 'Android SDK');
export const reactNativeSdkAdapter = makeAppAdapter('app_rn', 'React Native SDK');
export const flutterSdkAdapter = makeAppAdapter('app_flutter', 'Flutter SDK');
