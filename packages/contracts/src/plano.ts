import { z } from 'zod';

/** Dados para cadastrar um plano (POST /planos). Valores em CENTAVOS: R$ 99,90 = 9990. */
export const criarPlanoSchema = z.object({
  nome: z.string().trim().min(3, 'O nome precisa ter pelo menos 3 letras'),
  valorMensalCentavos: z
    .number()
    .int('Use centavos inteiros: R$ 99,90 = 9990')
    .positive('O valor precisa ser maior que zero'),
  duracaoMeses: z
    .number()
    .int('A duração precisa ser um número inteiro de meses')
    .min(1, 'A duração mínima é 1 mês')
    .max(24, 'A duração máxima é 24 meses'),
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
