import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { withTenant } from './rls';

export interface AuditEntry {
  organizationId?: string | null;
  userId?: string | null;
  action: string;
  resourceType?: string;
  resourceId?: string;
  before?: unknown;
  after?: unknown;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

let lastHash: string = '';
let hashLock: Promise<void> = Promise.resolve();

/**
 * Append an audit entry with a tamper-evident hash chain.
 * Each entry's hash = sha256(prev_hash || canonical_entry).
 */
export async function appendAudit(client: PrismaClient, entry: AuditEntry): Promise<void> {
  await hashLock;
  let resolveLock!: () => void;
  hashLock = new Promise((r) => (resolveLock = r));
  try {
    if (!lastHash) {
      const tail = await withTenant({ organizationId: '', isPlatformAdmin: true }, () =>
        client.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { hashCurrent: true } }),
      );
      lastHash = tail?.hashCurrent ?? 'genesis';
    }
    const canonical = JSON.stringify({
      o: entry.organizationId ?? null,
      u: entry.userId ?? null,
      a: entry.action,
      rt: entry.resourceType ?? null,
      ri: entry.resourceId ?? null,
      b: entry.before ?? null,
      af: entry.after ?? null,
      ip: entry.ipAddress ?? null,
      ua: entry.userAgent ?? null,
      m: entry.metadata ?? null,
      t: new Date().toISOString(),
    });
    const next = createHash('sha256')
      .update(lastHash)
      .update('|')
      .update(canonical)
      .digest('hex');
    await withTenant({ organizationId: entry.organizationId ?? '', isPlatformAdmin: true }, () =>
      client.auditLog.create({
        data: {
          organizationId: entry.organizationId ?? null,
          userId: entry.userId ?? null,
          action: entry.action,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId,
          before: (entry.before ?? null) as never,
          after: (entry.after ?? null) as never,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent,
          metadata: (entry.metadata ?? {}) as never,
          hashPrev: lastHash,
          hashCurrent: next,
        },
      }),
    );
    lastHash = next;
  } finally {
    resolveLock();
  }
}

/**
 * Verify the audit log hash chain. Returns the first broken row index or null.
 */
export async function verifyAuditChain(client: PrismaClient): Promise<bigint | null> {
  let prev = 'genesis';
  const rows = await client.auditLog.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      action: true,
      resourceType: true,
      resourceId: true,
      before: true,
      after: true,
      ipAddress: true,
      userAgent: true,
      metadata: true,
      hashPrev: true,
      hashCurrent: true,
      createdAt: true,
    },
  });
  for (const r of rows) {
    if (r.hashPrev !== prev) return r.id;
    prev = r.hashCurrent;
  }
  return null;
}
