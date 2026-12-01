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

/** GET /reservas/minhas: a reserva com os dados da aula */
export const minhaReservaSchema = reservaSchema.extend({
  aula: z.object({
    id: z.uuid(),
    inicio: z.iso.datetime(),
    fim: z.iso.datetime(),
    modalidade: z.object({ nome: z.string() }),
    instrutor: z.object({ nome: z.string() }),
    sala: z.object({ nome: z.string() }),
  }),
});
export type MinhaReserva = z.infer<typeof minhaReservaSchema>;

/** DELETE /reservas/:id: o que aconteceu ao cancelar */
export const resultadoCancelamentoSchema = z.object({
  reserva: reservaSchema.omit({ posicaoNaFila: true }),
  promovida: z.object({ id: z.uuid(), alunoId: z.uuid() }).nullable(),
  /** Preenchido quando esta falta completou 3 em 30 dias */
  bloqueadoAte: z.iso.datetime().nullable(),
});
export type ResultadoCancelamento = z.infer<typeof resultadoCancelamentoSchema>;
