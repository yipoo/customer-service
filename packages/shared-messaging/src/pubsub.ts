import Redis from 'ioredis';

let pub: Redis | null = null;
let sub: Redis | null = null;

function url(): string {
  return process.env.REDIS_URL ?? 'redis://localhost:6379';
}

export function getPublisher(): Redis {
  if (!pub) {
    pub = new Redis(url(), { lazyConnect: true, maxRetriesPerRequest: null });
    pub.connect().catch(() => {});
  }
  return pub;
}

export function getSubscriber(): Redis {
  if (!sub) {
    sub = new Redis(url(), { lazyConnect: true, maxRetriesPerRequest: null });
    sub.connect().catch(() => {});
  }
  return sub;
}

export interface PubSubEvent<T = unknown> {
  channel: string;
  payload: T;
  ts: number;
}

export async function publish(channel: string, payload: unknown): Promise<void> {
  try {
    await getPublisher().publish(channel, JSON.stringify({ channel, payload, ts: Date.now() }));
  } catch {
    // Redis may be down; we'll degrade gracefully
  }
}

export type SubHandler = (evt: PubSubEvent) => void | Promise<void>;

const handlers = new Map<string, Set<SubHandler>>();
let listenerWired = false;

export async function subscribe(channel: string, handler: SubHandler): Promise<() => void> {
  const set = handlers.get(channel) ?? new Set();
  set.add(handler);
  handlers.set(channel, set);

  const s = getSubscriber();
  if (!listenerWired) {
    s.on('message', (chan, msg) => {
      const set = handlers.get(chan);
      if (!set) return;
      try {
        const parsed = JSON.parse(msg) as PubSubEvent;
        for (const h of set) {
          Promise.resolve(h(parsed)).catch(() => {});
        }
      } catch {
        // ignore
      }
    });
    listenerWired = true;
  }
  try {
    await s.subscribe(channel);
  } catch {
    // ignore
  }
  return () => {
    set.delete(handler);
  };
}

export const Channels = {
  orgEvents: (orgId: string) => `org:${orgId}:events`,
  conversation: (convId: string) => `conv:${convId}`,
  userInbox: (userId: string) => `user:${userId}:inbox`,
  visitor: (visitorId: string) => `visitor:${visitorId}`,
  presence: (orgId: string) => `org:${orgId}:presence`,
};
