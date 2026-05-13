import type { ChannelType } from '@cs/shared-types';
import type { ChannelAdapter } from './types';
import { webWidgetAdapter } from './web-widget';
import { wechatAdapter } from './wechat';
import { wecomAdapter } from './wecom';
import { telegramAdapter } from './telegram';
import { whatsappAdapter } from './whatsapp';
import { messengerAdapter, instagramAdapter } from './messenger';
import { douyinAdapter, xiaohongshuAdapter, kuaishouAdapter } from './douyin';
import { emailAdapter } from './email';
import { iosSdkAdapter, androidSdkAdapter, reactNativeSdkAdapter, flutterSdkAdapter } from './app-sdk';

const REGISTRY: Partial<Record<ChannelType, ChannelAdapter>> = {
  web_widget: webWidgetAdapter,
  wechat_official: wechatAdapter,
  wecom: wecomAdapter,
  telegram: telegramAdapter,
  whatsapp: whatsappAdapter,
  messenger: messengerAdapter,
  instagram: instagramAdapter,
  douyin: douyinAdapter,
  xiaohongshu: xiaohongshuAdapter,
  kuaishou: kuaishouAdapter,
  email: emailAdapter,
  app_ios: iosSdkAdapter,
  app_android: androidSdkAdapter,
  app_rn: reactNativeSdkAdapter,
  app_flutter: flutterSdkAdapter,
};

export function getChannelAdapter(channel: ChannelType): ChannelAdapter | null {
  return REGISTRY[channel] ?? null;
}

export function listAdapters(): ChannelAdapter[] {
  return Object.values(REGISTRY) as ChannelAdapter[];
}
