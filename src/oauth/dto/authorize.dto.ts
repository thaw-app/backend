import { z } from 'zod';

export const authorizeQuerySchema = z.object({
  state: z.string().min(1).max(255),
  code_challenge: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
});

export type AuthorizeQueryDto = z.infer<typeof authorizeQuerySchema>;
