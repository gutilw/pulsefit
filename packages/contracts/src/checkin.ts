import { z } from 'zod';

/** GET /qr/meu-segredo: o que o celular do aluno precisa para gerar o QR */
export const meuSegredoQrSchema = z.object({
  alunoId: z.uuid(),
  segredo: z.string().min(16),
});
export type MeuSegredoQr = z.infer<typeof meuSegredoQrSchema>;

/** POST /checkins: o que a recepção manda depois de ler o QR */
export const registrarCheckinSchema = z.object({
  qr: z.string().trim().min(1, 'Leia o QR do aluno'),
  unidadeId: z.uuid('Unidade inválida'),
});
export type RegistrarCheckin = z.infer<typeof registrarCheckinSchema>;

/** A lotação de uma unidade: quantas pessoas estão dentro agora */
export const lotacaoSchema = z.object({
  unidadeId: z.uuid(),
  lotacao: z.number().int().nonnegative(),
  capacidadeMaxima: z.number().int().positive(),
});
export type Lotacao = z.infer<typeof lotacaoSchema>;

/** Resposta do POST /checkins */
export const resultadoCheckinSchema = z.object({
  checkin: z.object({
    id: z.uuid(),
    alunoId: z.uuid(),
    unidadeId: z.uuid(),
    entrada: z.iso.datetime(),
    saida: z.iso.datetime().nullable(),
  }),
  aluno: z.object({ id: z.uuid(), nome: z.string() }),
  /** As aulas reservadas que viraram PRESENTE com esta entrada */
  presencas: z.array(z.object({ aulaId: z.uuid(), modalidade: z.string() })),
  lotacao: lotacaoSchema,
});
export type ResultadoCheckin = z.infer<typeof resultadoCheckinSchema>;
