import { z } from 'zod';

/** Formato da resposta de GET /health — usado pela API (para responder) e pelo app (para ler). */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.iso.datetime(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
