import { z } from 'zod';

/**
 * Token request schema for OAuth 2.0
 * Zod drops unknown keys by default, ensuring only the specified fields are validated.
 */
export const tokenRequestSchema = z.discriminatedUnion('grant_type', [
  z.object({
    grant_type: z.literal('authorization_code'),
    code: z.string().min(1),
    code_verifier: z.string().min(43).max(128).optional(),
  }),
  z.object({
    grant_type: z.literal('refresh_token'),
    refresh_token: z.string().min(1),
  }),
]);

export const tokenResponseSchema = z.looseObject({
  access_token: z.string().min(1),
  token_type: z.string().min(1),
});

// Type representing the token request payload based on the schema
export type TokenRequestDto = z.infer<typeof tokenRequestSchema>;
