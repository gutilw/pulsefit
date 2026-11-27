import { z } from 'zod';

/** Dados que alguém precisa ENVIAR para cadastrar uma unidade (POST /unidades). */
export const criarUnidadeSchema = z.object({
  nome: z.string().trim().min(3, 'O nome precisa ter pelo menos 3 letras'),
  cidade: z.string().trim().min(2, 'Informe a cidade'),
  estado: z.string().trim().toUpperCase().length(2, 'Use a sigla do estado, ex.: SP'),
  capacidadeMaxima: z
    .number()
    .int('A capacidade precisa ser um número inteiro')
    .positive('A capacidade precisa ser maior que zero'),
});

export type CriarUnidade = z.infer<typeof criarUnidadeSchema>;

/** Como uma unidade VOLTA da API. */
export const unidadeSchema = criarUnidadeSchema.extend({
  id: z.uuid(),
  criadoEm: z.iso.datetime(),
  atualizadoEm: z.iso.datetime(),
});

export type Unidade = z.infer<typeof unidadeSchema>;
