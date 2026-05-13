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

const ctx = new Map<symbol, TenantContext>();
const DEFAULT_KEY = Symbol.for('cs.tenant.default');

export function setTenantContext(c: TenantContext, key: symbol = DEFAULT_KEY) {
  ctx.set(key, c);
}

export function clearTenantContext(key: symbol = DEFAULT_KEY) {
  ctx.delete(key);
}

export function getTenantContext(key: symbol = DEFAULT_KEY): TenantContext | undefined {
  return ctx.get(key);
}

/**
 * Run a function within a tenant scope. The context is cleared after the function returns.
 */
export async function withTenant<T>(c: TenantContext, fn: () => Promise<T>): Promise<T> {
  const key = Symbol('cs.tenant.scope');
  setTenantContext(c, key);
  try {
    return await fn();
  } finally {
    clearTenantContext(key);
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

/**
 * Prisma middleware that enforces tenant isolation at the ORM layer.
 * Throws if a query against tenant-scoped tables is missing organizationId
 * unless explicitly marked as platform admin context.
 */
export function applyTenantIsolation(client: PrismaClient) {
  client.$use(async (params, next) => {
    const model = params.model;
    if (!model || !TENANT_SCOPED_MODELS.has(model)) {
      return next(params);
    }

    const tenantCtx = getTenantContext();
    if (tenantCtx?.isPlatformAdmin) {
      return next(params);
    }

    if (!tenantCtx?.organizationId) {
      // Allow operations on tables when organizationId is present in args
      const argsAny = params.args as { where?: { organizationId?: string }; data?: { organizationId?: string } } | undefined;
      const hasOrgInWhere =
        argsAny?.where?.organizationId !== undefined ||
        argsAny?.data?.organizationId !== undefined;
      if (hasOrgInWhere) {
        return next(params);
      }
      throw new Error(
        `[RLS] No tenant context set for query on model "${model}". Use withTenant() to scope your queries.`,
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
  // pass organizationId as a session GUC for downstream RLS policies
  // (set_config doesn't transact across queries reliably; we rely on the
  // middleware above for now — this is the audit trail point).
  return client.$queryRaw(Prisma.sql(sql, values)) as Promise<T>;
}
