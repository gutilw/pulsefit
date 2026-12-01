import { z } from 'zod';

export const formaPagamentoSchema = z.enum(['PIX', 'BOLETO', 'CARTAO'], {
  error: 'Forma de pagamento: PIX, BOLETO ou CARTAO',
});
export type FormaPagamento = z.infer<typeof formaPagamentoSchema>;

export const statusAssinaturaSchema = z.enum(['PENDENTE', 'ATIVA', 'SUSPENSA', 'CANCELADA']);
export const statusMensalidadeSchema = z.enum(['ABERTA', 'PAGA', 'CANCELADA']);

/** O que o aluno ENVIA para contratar um plano (POST /assinaturas). */
export const contratarPlanoSchema = z.object({
  planoId: z.uuid('Plano inválido'),
  unidadeId: z.uuid('Unidade inválida'),
  formaPagamento: formaPagamentoSchema,
});
export type ContratarPlano = z.infer<typeof contratarPlanoSchema>;

export const mensalidadeSchema = z.object({
  id: z.uuid(),
  vencimento: z.iso.datetime(),
  valorOriginalCentavos: z.number().int(),
  taxaMatricula: z.boolean(),
  status: statusMensalidadeSchema,
  pagoEm: z.iso.datetime().nullable(),
  descontoCentavos: z.number().int().nullable(),
  multaCentavos: z.number().int().nullable(),
  jurosCentavos: z.number().int().nullable(),
  valorPagoCentavos: z.number().int().nullable(),
});
export type Mensalidade = z.infer<typeof mensalidadeSchema>;

/** Como uma assinatura VOLTA da API, com as mensalidades em ordem de vencimento. */
export const assinaturaSchema = z.object({
  id: z.uuid(),
  alunoId: z.uuid(),
  planoId: z.uuid(),
  unidadeId: z.uuid(),
  inicio: z.iso.datetime(),
  fim: z.iso.datetime(),
  formaPagamento: formaPagamentoSchema,
  status: statusAssinaturaSchema,
  mensalidades: z.array(mensalidadeSchema),
});
export type Assinatura = z.infer<typeof assinaturaSchema>;

/** GET /assinaturas/minha: a assinatura do aluno com o plano e a unidade (ou null) */
export const minhaAssinaturaSchema = assinaturaSchema
  .extend({
    plano: z.object({
      id: z.uuid(),
      nome: z.string(),
      duracaoMeses: z.number().int(),
      valorMensalCentavos: z.number().int(),
      limiteAulasSemana: z.number().int().nullable(),
    }),
    unidade: z.object({ id: z.uuid(), nome: z.string() }),
  })
  .nullable();
export type MinhaAssinatura = z.infer<typeof minhaAssinaturaSchema>;
