import { z } from 'zod';

export const statusReservaSchema = z.enum([
  'CONFIRMADA',
  'ESPERA',
  'CANCELADA',
  'PRESENTE',
  'FALTA',
]);
export type StatusReserva = z.infer<typeof statusReservaSchema>;

/** Como uma reserva VOLTA da API */
export const reservaSchema = z.object({
  id: z.uuid(),
  aulaId: z.uuid(),
  alunoId: z.uuid(),
  status: statusReservaSchema,
  canceladaEm: z.iso.datetime().nullable(),
  criadoEm: z.iso.datetime(),
  /** Só para quem está na fila: 1 = primeiro da fila */
  posicaoNaFila: z.number().int().positive().nullable(),
});
export type Reserva = z.infer<typeof reservaSchema>;
