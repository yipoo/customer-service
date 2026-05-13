import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  totpCode: z.string().regex(/^\d{6}$/).optional(),
  deviceFingerprint: z.string().max(200).optional(),
});

export const RegisterSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200).regex(/^(?=.*[a-zA-Z])(?=.*\d).+$/, 'Must contain letters and numbers'),
  name: z.string().min(1).max(100),
  organizationName: z.string().min(1).max(200),
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(10).max(500),
});

export const Setup2FASchema = z.object({
  totpCode: z.string().regex(/^\d{6}$/),
});

export const InviteUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  role: z.enum(['admin', 'manager', 'agent', 'qc', 'billing', 'custom']),
  skillGroupIds: z.array(z.string().uuid()).optional(),
});

export type LoginInput = z.infer<typeof LoginSchema>;
export type RegisterInput = z.infer<typeof RegisterSchema>;
export type RefreshInput = z.infer<typeof RefreshSchema>;
export type InviteUserInput = z.infer<typeof InviteUserSchema>;

export interface AuthSession {
  userId: string;
  organizationId: string;
  email: string;
  name: string;
  role: string;
  exp: number;
}
