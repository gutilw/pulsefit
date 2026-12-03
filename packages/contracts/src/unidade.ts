import { somenteDigitos } from '@pulsefit/domain';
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

// ───────────────────────── Endereço ─────────────────────────

/** PUT /unidades/:id/endereco — cidade e estado ficam na própria unidade */
export const salvarEnderecoSchema = z.object({
  logradouro: z.string().trim().min(3, 'Informe a rua ou avenida'),
  numero: z.string().trim().min(1, 'Informe o número (ou s/n)'),
  complemento: z.string().trim().min(1).nullable().default(null),
  bairro: z.string().trim().min(2, 'Informe o bairro'),
  // aceita "01310-200" ou "01310200"; guarda só os números
  cep: z
    .string()
    .transform(somenteDigitos)
    .refine((cep) => cep.length === 8, 'O CEP tem 8 números'),
});
export type SalvarEndereco = z.infer<typeof salvarEnderecoSchema>;

/** Como o endereço VOLTA da API */
export const enderecoSchema = z.object({
  logradouro: z.string(),
  numero: z.string(),
  complemento: z.string().nullable(),
  bairro: z.string(),
  cep: z.string().length(8),
});
export type Endereco = z.infer<typeof enderecoSchema>;

// ───────────────────────── Horário de funcionamento ─────────────────────────

/** "06:00" (horário de Brasília) */
const horaMinuto = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, ex.: 06:00');

/** Um dia de funcionamento: 1 = segunda ... 7 = domingo. Dia sem linha = fechado. */
export const horarioSchema = z
  .object({
    diaDaSemana: z.number().int().min(1, 'Dia de 1 (segunda) a 7 (domingo)').max(7),
    abre: horaMinuto,
    fecha: horaMinuto,
  })
  .refine((h) => h.abre < h.fecha, {
    message: 'A unidade precisa abrir antes de fechar',
    path: ['fecha'],
  });
export type Horario = z.infer<typeof horarioSchema>;

/** PUT /unidades/:id/horarios — troca a semana inteira de uma vez */
export const salvarHorariosSchema = z.object({
  horarios: z
    .array(horarioSchema)
    .max(7)
    .refine(
      (lista) => new Set(lista.map((h) => h.diaDaSemana)).size === lista.length,
      'Cada dia da semana só pode aparecer uma vez',
    ),
});
export type SalvarHorarios = z.infer<typeof salvarHorariosSchema>;

/** GET /unidades — cada unidade com o endereço e a semana (ordenada de segunda a domingo) */
export const unidadeComDetalhesSchema = unidadeSchema.extend({
  endereco: enderecoSchema.nullable(),
  horarios: z.array(horarioSchema),
});
export type UnidadeComDetalhes = z.infer<typeof unidadeComDetalhesSchema>;
