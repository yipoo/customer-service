import { z } from 'zod';

export const VisitorIdentitySchema = z.object({
  externalId: z.string().max(200),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  name: z.string().max(200).optional(),
  avatarUrl: z.string().url().optional(),
  customAttrs: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const VisitorEventSchema = z.object({
  visitorId: z.string().uuid().optional(),
  externalId: z.string().optional(),
  eventType: z.string().max(80),
  eventData: z.record(z.unknown()).optional(),
  pageUrl: z.string().url().optional(),
  occurredAt: z.string().datetime().optional(),
});

export type VisitorIdentityInput = z.infer<typeof VisitorIdentitySchema>;
export type VisitorEventInput = z.infer<typeof VisitorEventSchema>;
