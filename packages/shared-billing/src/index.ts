import type { PrismaClient } from '@cs/shared-db';
import { PlanConfig, type Plan } from '@cs/shared-types';

export { PlanConfig } from '@cs/shared-types';

export interface UsageSnapshot {
  plan: Plan;
  seats: { used: number; limit: number };
  aiMessages: { used: number; limit: number };
  storage: { usedMb: number; limit: number };
  conversations: { used: number };
  predictedOverageCents: number;
}

export async function getUsageSnapshot(prisma: PrismaClient, organizationId: string): Promise<UsageSnapshot> {
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  const plan = (org?.plan ?? 'free') as Plan;
  const cfg = PlanConfig[plan];
  const period = new Date().toISOString().slice(0, 7);
  const meters = await prisma.usageMeter.findMany({
    where: { organizationId, period },
  });
  const m = (metric: string) => Number(meters.find((x) => x.metric === metric)?.value ?? 0);
  const used = {
    seats: m('seats'),
    aiMessages: m('ai_messages'),
    storage: m('storage_mb'),
    conversations: m('conversations'),
  };
  const overage = Math.max(0, used.aiMessages - cfg.aiMessagesPerMonth);
  const rate = cfg.overageCnyPerAiMessage ?? 0;
  const overageCents = Math.round(overage * (rate < 0 ? 0 : rate) * 100);
  return {
    plan,
    seats: { used: used.seats, limit: cfg.seats },
    aiMessages: { used: used.aiMessages, limit: cfg.aiMessagesPerMonth },
    storage: { usedMb: used.storage, limit: 999999 },
    conversations: { used: used.conversations },
    predictedOverageCents: overageCents,
  };
}

export async function ensureAiQuota(prisma: PrismaClient, organizationId: string): Promise<{ ok: boolean; reason?: string }> {
  const snap = await getUsageSnapshot(prisma, organizationId);
  if (snap.plan === 'free' && snap.aiMessages.used >= snap.aiMessages.limit) {
    return { ok: false, reason: '免费版 AI 消息额度已用完，请升级。' };
  }
  return { ok: true };
}

export async function recordSeatUsage(prisma: PrismaClient, organizationId: string): Promise<void> {
  const seats = await prisma.user.count({
    where: { organizationId, deletedAt: null, status: { not: 'disabled' } },
  });
  const period = new Date().toISOString().slice(0, 7);
  await prisma.usageMeter.upsert({
    where: { organizationId_metric_period: { organizationId, metric: 'seats', period } },
    update: { value: seats },
    create: { organizationId, metric: 'seats', period, value: seats },
  });
}

/**
 * Compute yearly bill in CNY cents based on plan and seats.
 */
export function computeYearlyBillCents(plan: Plan, seats: number): number {
  const cfg = PlanConfig[plan];
  if (cfg.pricePerSeatYearly < 0) return 0; // negotiated
  return cfg.pricePerSeatYearly * seats * 100;
}
