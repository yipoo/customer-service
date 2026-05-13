import { WebSocketServer, WebSocket } from 'ws';
import { createServer, type IncomingMessage } from 'node:http';
import { URL } from 'node:url';
import { verifyAccessToken } from '@cs/shared-auth';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { Channels, publish, subscribe, rateLimit } from '@cs/shared-messaging';
import { sanitizePlainText } from '@cs/shared-messaging';
import type { WireEvent, WireMessage } from '@cs/shared-types';

applyTenantIsolation(prisma);

const PORT = Number(process.env.REALTIME_PORT ?? 4000);

interface ClientCtx {
  id: string;
  kind: 'agent' | 'visitor';
  organizationId: string;
  userId?: string;
  visitorId?: string;
  conversationIds: Set<string>;
  lastPongAt: number;
}

const clients = new Map<WebSocket, ClientCtx>();
const conversationSubs = new Map<string, Set<WebSocket>>();
const userSubs = new Map<string, Set<WebSocket>>();
const orgSubs = new Map<string, Set<WebSocket>>();

const http = createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, clients: clients.size, ts: Date.now() }));
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({ noServer: true });

http.on('upgrade', async (req, socket, head) => {
  try {
    const ctx = await authenticate(req);
    if (!ctx) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      attach(ws, ctx);
    });
  } catch (e) {
    console.error('upgrade error', e);
    socket.destroy();
  }
});

async function authenticate(req: IncomingMessage): Promise<ClientCtx | null> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const token = url.searchParams.get('token') ?? '';
  const kind = url.searchParams.get('kind') as 'agent' | 'visitor' | null;

  if (kind === 'visitor') {
    const orgSlug = url.searchParams.get('org');
    const visitorId = url.searchParams.get('visitorId');
    if (!orgSlug || !visitorId) return null;
    const rl = await rateLimit('ws-connect', `visitor:${visitorId}`, 60, 60);
    if (!rl.ok) return null;
    const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
    if (!org || org.status === 'suspended' || org.status === 'deleted') return null;
    // Prisma's `id` column is UUID — passing a non-UUID throws. Try UUID lookup
    // first only when the input looks like a UUID, then fall back to externalId.
    const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(visitorId);
    const visitor = await withTenant({ organizationId: org.id, isPlatformAdmin: true }, () =>
      prisma.visitor.findFirst({
        where: {
          organizationId: org.id,
          OR: looksLikeUuid
            ? [{ id: visitorId }, { externalId: visitorId }]
            : [{ externalId: visitorId }],
        },
      }),
    ).catch((e) => {
      console.warn('[ws-auth] visitor lookup failed:', (e as Error).message);
      return null;
    });
    return {
      id: crypto.randomUUID(),
      kind: 'visitor',
      organizationId: org.id,
      visitorId: visitor?.id ?? visitorId,
      conversationIds: new Set(),
      lastPongAt: Date.now(),
    };
  }

  // agent path: requires JWT
  if (!token) return null;
  try {
    const session = await verifyAccessToken(token);
    const rl = await rateLimit('ws-connect', `user:${session.userId}`, 120, 60);
    if (!rl.ok) return null;
    return {
      id: crypto.randomUUID(),
      kind: 'agent',
      organizationId: session.organizationId,
      userId: session.userId,
      conversationIds: new Set(),
      lastPongAt: Date.now(),
    };
  } catch {
    return null;
  }
}

function attach(ws: WebSocket, ctx: ClientCtx) {
  clients.set(ws, ctx);
  addSub(orgSubs, ctx.organizationId, ws);
  if (ctx.userId) addSub(userSubs, ctx.userId, ws);

  console.log(`[ws] ${ctx.kind} connected: ${ctx.userId ?? ctx.visitorId}`);

  send(ws, { type: 'system:notice', payload: { msg: 'connected', kind: ctx.kind }, ts: Date.now() });

  ws.on('message', async (raw) => {
    let evt: WireEvent;
    try {
      evt = JSON.parse(String(raw)) as WireEvent;
    } catch {
      return;
    }
    try {
      await handleEvent(ws, ctx, evt);
    } catch (e) {
      console.error('[ws] handler error', e);
      send(ws, {
        type: 'system:notice',
        payload: { error: (e as Error).message },
        ts: Date.now(),
      });
    }
  });

  ws.on('pong', () => {
    ctx.lastPongAt = Date.now();
  });

  ws.on('close', () => {
    detach(ws, ctx);
  });

  // initial subscribe — agents listen to their org events & their user inbox
  if (ctx.kind === 'agent') {
    subscribe(Channels.orgEvents(ctx.organizationId), (e) => broadcastToOrg(ctx.organizationId, e.payload as WireEvent));
    if (ctx.userId) {
      subscribe(Channels.userInbox(ctx.userId), (e) => deliverToUser(ctx.userId!, e.payload as WireEvent));
    }
  } else if (ctx.kind === 'visitor' && ctx.visitorId) {
    subscribe(Channels.visitor(ctx.visitorId), (e) => deliverToVisitor(ws, e.payload as WireEvent));
  }
}

function detach(ws: WebSocket, ctx: ClientCtx) {
  clients.delete(ws);
  removeSub(orgSubs, ctx.organizationId, ws);
  if (ctx.userId) removeSub(userSubs, ctx.userId, ws);
  for (const cid of ctx.conversationIds) removeSub(conversationSubs, cid, ws);
  console.log(`[ws] ${ctx.kind} disconnected: ${ctx.userId ?? ctx.visitorId}`);
}

function addSub(map: Map<string, Set<WebSocket>>, key: string, ws: WebSocket) {
  const set = map.get(key) ?? new Set();
  set.add(ws);
  map.set(key, set);
}
function removeSub(map: Map<string, Set<WebSocket>>, key: string, ws: WebSocket) {
  const set = map.get(key);
  if (!set) return;
  set.delete(ws);
  if (set.size === 0) map.delete(key);
}

function send(ws: WebSocket, evt: WireEvent) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(evt));
}

function broadcastToOrg(orgId: string, evt: WireEvent) {
  const set = orgSubs.get(orgId);
  if (!set) return;
  for (const ws of set) send(ws, evt);
}

function deliverToUser(userId: string, evt: WireEvent) {
  const set = userSubs.get(userId);
  if (!set) return;
  for (const ws of set) send(ws, evt);
}

function deliverToVisitor(ws: WebSocket, evt: WireEvent) {
  send(ws, evt);
}

function broadcastToConversation(convId: string, evt: WireEvent) {
  const set = conversationSubs.get(convId);
  if (!set) return;
  for (const ws of set) send(ws, evt);
}

async function handleEvent(ws: WebSocket, ctx: ClientCtx, evt: WireEvent) {
  if (evt.type === 'message:new') {
    const p = evt.payload as { conversationId: string; content: string; type?: string; clientMessageId?: string };
    await handleSendMessage(ws, ctx, p);
  } else if (evt.type === 'conversation:typing') {
    const p = evt.payload as { conversationId: string; isTyping: boolean };
    broadcastToConversation(p.conversationId, {
      type: 'conversation:typing',
      payload: { conversationId: p.conversationId, who: ctx.kind, isTyping: p.isTyping },
      ts: Date.now(),
    });
  } else if (evt.type === 'message:read') {
    const p = evt.payload as { conversationId: string; messageId: string };
    await markRead(ctx, p);
  } else if (evt.type === 'presence:update') {
    if (ctx.userId) {
      await withTenant({ organizationId: ctx.organizationId, userId: ctx.userId }, async () => {
        await prisma.user.update({
          where: { id: ctx.userId! },
          data: { status: (evt.payload as { status: 'online' | 'busy' | 'away' | 'offline' }).status },
        });
      });
      broadcastToOrg(ctx.organizationId, evt);
    }
  } else if (evt.type === 'cobrowse:event') {
    const p = evt.payload as { conversationId: string };
    broadcastToConversation(p.conversationId, evt);
  } else if ((evt.type as string) === 'subscribe') {
    const p = evt.payload as { conversationId: string };
    if (await canAccessConversation(ctx, p.conversationId)) {
      ctx.conversationIds.add(p.conversationId);
      addSub(conversationSubs, p.conversationId, ws);
      subscribe(Channels.conversation(p.conversationId), (e) =>
        broadcastToConversation(p.conversationId, e.payload as WireEvent),
      );
    }
  }
}

async function canAccessConversation(ctx: ClientCtx, conversationId: string): Promise<boolean> {
  try {
    const conv = await withTenant({ organizationId: ctx.organizationId, isPlatformAdmin: false }, () =>
      prisma.conversation.findFirst({ where: { id: conversationId }, select: { id: true, visitorId: true, organizationId: true } }),
    );
    if (!conv) return false;
    if (conv.organizationId !== ctx.organizationId) return false;
    if (ctx.kind === 'visitor' && ctx.visitorId !== conv.visitorId) return false;
    return true;
  } catch {
    return false;
  }
}

async function handleSendMessage(
  ws: WebSocket,
  ctx: ClientCtx,
  payload: { conversationId: string; content: string; type?: string; clientMessageId?: string; attachments?: unknown[] },
) {
  const rl = await rateLimit('msg-send', `${ctx.kind}:${ctx.userId ?? ctx.visitorId}`, 60, 60);
  if (!rl.ok) {
    send(ws, { type: 'system:notice', payload: { error: '消息发送过于频繁' }, ts: Date.now() });
    return;
  }
  if (!(await canAccessConversation(ctx, payload.conversationId))) {
    send(ws, { type: 'system:notice', payload: { error: '无权访问此会话' }, ts: Date.now() });
    return;
  }
  const content = sanitizePlainText(payload.content ?? '').slice(0, 20000);
  if (!content && !(payload.attachments && payload.attachments.length)) return;

  const wireMsg = await withTenant({ organizationId: ctx.organizationId, userId: ctx.userId }, async () => {
    const lastSeq = await prisma.message.aggregate({
      where: { conversationId: payload.conversationId },
      _max: { sequence: true },
    });
    const seq = (lastSeq._max.sequence ?? 0n) + 1n;
    const msg = await prisma.message.create({
      data: {
        organizationId: ctx.organizationId,
        conversationId: payload.conversationId,
        senderUserId: ctx.userId,
        senderVisitorId: ctx.visitorId,
        direction: ctx.kind === 'visitor' ? 'inbound' : 'outbound',
        type: (payload.type as 'text') ?? 'text',
        contentPlain: content,
        clientMessageId: payload.clientMessageId,
        sequence: seq,
        attachments: (payload.attachments ?? []) as never,
      },
    });
    await prisma.conversation.update({
      where: { id: payload.conversationId },
      data: { lastMessageAt: new Date(), messageCount: { increment: 1 } },
    });
    return {
      id: msg.id,
      conversationId: msg.conversationId,
      organizationId: msg.organizationId,
      direction: msg.direction,
      type: msg.type,
      content: msg.contentPlain ?? '',
      senderUserId: msg.senderUserId ?? undefined,
      senderVisitorId: msg.senderVisitorId ?? undefined,
      sequence: Number(msg.sequence),
      createdAt: msg.createdAt.toISOString(),
    } satisfies WireMessage;
  });

  const evt: WireEvent = { type: 'message:new', payload: wireMsg, ts: Date.now() };
  broadcastToConversation(payload.conversationId, evt);
  await publish(Channels.conversation(payload.conversationId), evt);
  await publish(Channels.orgEvents(ctx.organizationId), evt);
}

async function markRead(ctx: ClientCtx, payload: { conversationId: string; messageId: string }) {
  await withTenant({ organizationId: ctx.organizationId, userId: ctx.userId }, async () => {
    await prisma.message.update({
      where: { id: payload.messageId },
      data: { readAt: new Date() },
    }).catch(() => {});
  });
  const evt: WireEvent = { type: 'message:read', payload, ts: Date.now() };
  broadcastToConversation(payload.conversationId, evt);
}

// heartbeat
setInterval(() => {
  const now = Date.now();
  for (const [ws, ctx] of clients) {
    if (now - ctx.lastPongAt > 90_000) {
      ws.terminate();
      continue;
    }
    try {
      ws.ping();
    } catch {
      ws.terminate();
    }
  }
}, 30_000);

http.listen(PORT, () => {
  console.log(`🚀 Realtime gateway on :${PORT}`);
});
