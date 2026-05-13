import { z } from 'zod';

export const AgentStatusEnum = z.enum(['online', 'busy', 'away', 'break_time', 'offline', 'disabled']);

export const UpdateAgentStatusSchema = z.object({
  status: AgentStatusEnum,
  reason: z.string().max(200).optional(),
});

export const TransferSchema = z.object({
  conversationId: z.string().uuid(),
  targetUserId: z.string().uuid().optional(),
  targetSkillGroupId: z.string().uuid().optional(),
  preferLastAgent: z.boolean().default(false),
  note: z.string().max(500).optional(),
});

export type UpdateAgentStatusInput = z.infer<typeof UpdateAgentStatusSchema>;
export type TransferInput = z.infer<typeof TransferSchema>;
