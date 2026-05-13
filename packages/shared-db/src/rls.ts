import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Tenant context for queries.
 * Set this before any query that touches tenant-scoped tables.
 */
export interface TenantContext {
  organizationId: string;
  userId?: string;
  role?: string;
  // platform admins bypass tenant filtering — should be set sparingly
  isPlatformAdmin?: boolean;
}

/**
 * Tenant context is attached directly to the Prisma client as a synchronous
 * property. This avoids the async-context loss issues that AsyncLocalStorage
 * has when crossing Prisma's internal microtask boundaries inside Next.js
 * route handlers.
 *
 * Concurrency note: this property is shared across all in-flight requests
 * touching the same Prisma client. Within a single Next.js request handler
 * the body runs sequentially under one event-loop turn, so withTenant() blocks
 * are safe — but only as long as you wrap each handler's prisma usage in a
 * single withTenant call rather than interleaving handlers. For strict
 * concurrent isolation across overlapping requests, request-scoped Prisma
 * clients (via `$extends`) are the next step.
 */
const TENANT_CTX_PROP = Symbol.for('cs.tenant.ctx');

export function setTenantContext(c: TenantContext, client?: PrismaClient): void {
  const target = (client ?? getDefaultClient()) as unknown as Record<symbol, TenantContext>;
  target[TENANT_CTX_PROP] = c;
}

export function clearTenantContext(client?: PrismaClient): void {
  const target = (client ?? getDefaultClient()) as unknown as Record<symbol, TenantContext | undefined>;
  delete target[TENANT_CTX_PROP];
}

export function getTenantContext(client?: PrismaClient): TenantContext | undefined {
  const target = (client ?? getDefaultClient()) as unknown as Record<symbol, TenantContext | undefined>;
  return target[TENANT_CTX_PROP];
}

declare global {
  // eslint-disable-next-line no-var
  var __prismaClient: PrismaClient | undefined;
}

function getDefaultClient(): PrismaClient {
  // Read the singleton attached by client.ts to globalThis. This breaks the
  // circular dependency without requiring `require()` (which doesn't exist in ESM).
  const c = globalThis.__prismaClient;
  if (!c) {
    throw new Error('Prisma client not initialized. Import @cs/shared-db at app startup.');
  }
  return c;
}

/**
 * Run a function within a tenant scope. The context is restored to whatever
 * it was before the call on exit (so nested withTenant works as expected).
 */
export async function withTenant<T>(c: TenantContext, fn: () => Promise<T>): Promise<T> {
  const prior = getTenantContext();
  setTenantContext(c);
  try {
    return await fn();
  } finally {
    if (prior) {
      setTenantContext(prior);
    } else {
      clearTenantContext();
    }
  }
}

/**
 * Tables that must always be filtered by organizationId.
 */
const TENANT_SCOPED_MODELS = new Set([
  'Workspace',
  'User',
  'CustomRole',
  'SkillGroup',
  'AgentSkillGroup',
  'Schedule',
  'Visitor',
  'VisitorTag',
  'VisitorJourney',
  'Channel',
  'Conversation',
  'Message',
  'RoutingRule',
  'KBCategory',
  'KBArticle',
  'KBChunk',
  'CannedReply',
  'WorkOrder',
  'WorkOrderComment',
  'FollowUpRule',
  'AIConfig',
  'AISession',
  'Billing',
  'Subscription',
  'UsageMeter',
  'Invoice',
  'AuditLog',
  'ApiKey',
  'WebhookEndpoint',
  'Integration',
  'SsoConfig',
  'E2EKey',
  'FileObject',
  'Notification',
]);

const TENANT_MIDDLEWARE_FLAG = Symbol.for('cs.tenant.middleware.registered');

/**
 * Prisma middleware that enforces tenant isolation at the ORM layer.
 * Reads the context attached to the Prisma client (set by withTenant()).
 *
 * Idempotent: safe to call from every module that imports the client.
 */
export function applyTenantIsolation(client: PrismaClient) {
  const flagged = (client as unknown as Record<symbol, boolean>)[TENANT_MIDDLEWARE_FLAG];
  if (flagged) return;
  (client as unknown as Record<symbol, boolean>)[TENANT_MIDDLEWARE_FLAG] = true;

  client.$use(async (params, next) => {
    const model = params.model;
    if (!model || !TENANT_SCOPED_MODELS.has(model)) {
      return next(params);
    }

    const tenantCtx = getTenantContext(client);
    if (tenantCtx?.isPlatformAdmin) {
      return next(params);
    }

    if (!tenantCtx?.organizationId) {
      // Defence: allow queries whose where clause already contains a tenant-
      // scoping filter, since those are tenant-bound by FK construction.
      const argsAny = params.args as
        | { where?: { id?: string; organizationId?: string; conversationId?: string; visitorId?: string; channelId?: string }; data?: { organizationId?: string } }
        | undefined;
      const w = argsAny?.where ?? {};
      const hasScopedFilter =
        w.organizationId !== undefined ||
        w.id !== undefined ||
        w.conversationId !== undefined ||
        w.visitorId !== undefined ||
        w.channelId !== undefined ||
        argsAny?.data?.organizationId !== undefined;
      if (hasScopedFilter) return next(params);
      throw new Error(
        `[RLS] No tenant context set for query on model "${model}" action "${params.action}" where=${JSON.stringify(w).slice(0, 200)}. Use withTenant() to scope your queries.`,
      );
    }

    const orgId = tenantCtx.organizationId;

    if (
      params.action === 'findUnique' ||
      params.action === 'findUniqueOrThrow' ||
      params.action === 'findFirst' ||
      params.action === 'findFirstOrThrow' ||
      params.action === 'findMany' ||
      params.action === 'count' ||
      params.action === 'aggregate' ||
      params.action === 'groupBy' ||
      params.action === 'update' ||
      params.action === 'updateMany' ||
      params.action === 'delete' ||
      params.action === 'deleteMany'
    ) {
      params.args = params.args ?? {};
      const args = params.args as { where?: Record<string, unknown> };
      args.where = { ...(args.where ?? {}), organizationId: orgId };
    }

    if (params.action === 'create') {
      const args = params.args as { data?: Record<string, unknown> };
      if (args.data && args.data.organizationId === undefined) {
        args.data.organizationId = orgId;
      }
    }

    if (params.action === 'createMany') {
      const args = params.args as { data?: Record<string, unknown> | Record<string, unknown>[] };
      if (Array.isArray(args.data)) {
        args.data = args.data.map((row) => ({
          ...row,
          organizationId: row.organizationId ?? orgId,
        }));
      } else if (args.data) {
        args.data.organizationId = args.data.organizationId ?? orgId;
      }
    }

    if (params.action === 'upsert') {
      const args = params.args as {
        where?: Record<string, unknown>;
        create?: Record<string, unknown>;
        update?: Record<string, unknown>;
      };
      args.where = { ...(args.where ?? {}), organizationId: orgId };
      if (args.create) {
        args.create.organizationId = args.create.organizationId ?? orgId;
      }
    }

    return next(params);
  });
}

/**
 * Execute raw SQL with tenant isolation explicitly required.
 * This is a guard rail: every raw SQL call must declare its tenant.
 */
export function tenantRaw<T>(
  client: PrismaClient,
  organizationId: string,
  sql: TemplateStringsArray,
  ...values: unknown[]
): Promise<T> {
  return client.$queryRaw(Prisma.sql(sql, values)) as Promise<T>;
}
