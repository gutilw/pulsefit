import { z } from 'zod';

/** Dados para cadastrar um plano (POST /planos). Valores em CENTAVOS: R$ 99,90 = 9990. */
export const criarPlanoSchema = z.object({
  nome: z.string().trim().min(3, 'O nome precisa ter pelo menos 3 letras'),
  /// Texto livre para o aluno entender o plano (opcional)
  descricao: z.string().trim().min(1).max(500).nullable().default(null),
  valorMensalCentavos: z
    .number()
    .int('Use centavos inteiros: R$ 99,90 = 9990')
    .positive('O valor precisa ser maior que zero'),
  // O desafio só permite planos de 1, 6 ou 12 meses (6 e 12 têm desconto)
  duracaoMeses: z.union([z.literal(1), z.literal(6), z.literal(12)], {
    error: 'A duração precisa ser 1, 6 ou 12 meses',
  }),
  /** Vazio (null) = aulas ilimitadas */
  limiteAulasSemana: z
    .number()
    .int('O limite precisa ser um número inteiro')
    .positive('O limite precisa ser maior que zero')
    .nullable()
    .default(null),
  acessoTodasUnidades: z.boolean().default(false),
});

export type CriarPlano = z.infer<typeof criarPlanoSchema>;

/** Como um plano VOLTA da API. */
export const planoSchema = criarPlanoSchema.extend({
  id: z.uuid(),
  ativo: z.boolean(),
  criadoEm: z.iso.datetime(),
  atualizadoEm: z.iso.datetime(),
});

export type Plano = z.infer<typeof planoSchema>;
