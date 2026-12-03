import { hojeEmBrasilia } from '@pulsefit/domain';
import { z } from 'zod';

/** Os valores que mudam com o tempo e ficam com histórico (hoje: só a taxa de matrícula) */
export const chaveValorSchema = z.enum(['TAXA_MATRICULA'], { error: 'Valor desconhecido' });
export type ChaveValor = z.infer<typeof chaveValorSchema>;

/**
 * POST /financeiro/valores — um reajuste: o novo valor e a partir de quando vale.
 * Não dá para mudar o passado: cobranças já geradas guardam o valor da época.
 */
export const novoValorSchema = z.object({
  chave: chaveValorSchema,
  valorCentavos: z
    .number()
    .int('Use centavos inteiros: R$ 99,90 = 9990')
    .positive('O valor precisa ser maior que zero'),
  vigenteDesde: z.iso
    .date('Use o formato AAAA-MM-DD')
    .refine((d) => d >= hojeEmBrasilia(), 'O reajuste vale de hoje em diante, não no passado'),
});
export type NovoValor = z.infer<typeof novoValorSchema>;

/** GET /financeiro/valores — o histórico, do mais novo para o mais antigo */
export const valorSchema = z.object({
  id: z.uuid(),
  chave: chaveValorSchema,
  valorCentavos: z.number().int(),
  vigenteDesde: z.iso.date(),
  /** true = é o que vale hoje */
  vigenteAgora: z.boolean(),
});
export type Valor = z.infer<typeof valorSchema>;
