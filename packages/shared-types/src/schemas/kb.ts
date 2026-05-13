import { z } from 'zod';

export const KBArticleSchema = z.object({
  id: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  title: z.string().min(1).max(200),
  slug: z.string().min(1).max(200),
  summary: z.string().max(500).optional(),
  content: z.string().min(1).max(100000),
  tags: z.array(z.string().max(40)).max(20).optional(),
  channels: z.array(z.string()).optional(),
  audienceTags: z.array(z.string()).optional(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
});

export const KBSearchSchema = z.object({
  q: z.string().min(1).max(500),
  topK: z.number().int().min(1).max(20).default(5),
  filters: z
    .object({
      categoryIds: z.array(z.string().uuid()).optional(),
      channels: z.array(z.string()).optional(),
      audienceTags: z.array(z.string()).optional(),
    })
    .optional(),
});

export type KBArticleInput = z.infer<typeof KBArticleSchema>;
export type KBSearchInput = z.infer<typeof KBSearchSchema>;
