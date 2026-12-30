import { z } from 'zod';

export const callbackQuerySchema = z.record(z.string(), z.string());

export type CallbackQuery = z.infer<typeof callbackQuerySchema>;
