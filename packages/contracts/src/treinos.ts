import { z } from 'zod';

/** Data sem hora, ex.: "2026-12-31" */
const data = z.iso.date('Use a data no formato AAAA-MM-DD');

/** Texto opcional: vazio ou ausente vira null */
const textoOpcional = z.string().trim().min(1).nullable().default(null);

// ───────────────────────── Exercício ─────────────────────────

export const exercicioSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  grupoMuscular: z.string(),
});
export type Exercicio = z.infer<typeof exercicioSchema>;

// ───────────────────────── Ficha: o que o instrutor ENVIA ─────────────────────────

/** Um exercício da ficha, como o instrutor preenche (a ordem é a posição na lista) */
export const itemFichaEntradaSchema = z.object({
  exercicioId: z.uuid('Exercício inválido'),
  series: z.number().int().min(1, 'Pelo menos 1 série').max(20, 'No máximo 20 séries'),
  repeticoes: z
    .number()
    .int()
    .min(1, 'Pelo menos 1 repetição')
    .max(100, 'No máximo 100 repetições'),
  cargaKg: z.number().min(0, 'A carga não pode ser negativa').max(500).nullable().default(null),
  descansoSegundos: z
    .number()
    .int()
    .min(0, 'O descanso não pode ser negativo')
    .max(600, 'Descanso de no máximo 10 minutos'),
  observacoes: textoOpcional,
});
export type ItemFichaEntrada = z.infer<typeof itemFichaEntradaSchema>;

/** POST /fichas/:id/versoes — editar a ficha (gera a versão seguinte) */
export const novaVersaoFichaSchema = z.object({
  validaAte: data,
  observacoes: textoOpcional,
  itens: z
    .array(itemFichaEntradaSchema)
    .min(1, 'A ficha precisa de pelo menos um exercício')
    .max(30, 'No máximo 30 exercícios por ficha'),
});
export type NovaVersaoFicha = z.infer<typeof novaVersaoFichaSchema>;

/** POST /fichas — criar a ficha de um aluno (já nasce com a versão 1) */
export const criarFichaSchema = novaVersaoFichaSchema.extend({
  alunoId: z.uuid('Aluno inválido'),
  nome: z.string().trim().min(2, 'Dê um nome para a ficha (ex.: Treino A)'),
});
export type CriarFicha = z.infer<typeof criarFichaSchema>;

// ───────────────────────── Ficha: como ela VOLTA da API ─────────────────────────

export const itemFichaSchema = z.object({
  id: z.uuid(),
  ordem: z.number().int().positive(),
  exercicio: exercicioSchema,
  series: z.number().int(),
  repeticoes: z.number().int(),
  cargaKg: z.number().nullable(),
  descansoSegundos: z.number().int(),
  observacoes: z.string().nullable(),
});
export type ItemFicha = z.infer<typeof itemFichaSchema>;

export const versaoFichaSchema = z.object({
  id: z.uuid(),
  numero: z.number().int().positive(),
  validaAte: z.iso.date(),
  observacoes: z.string().nullable(),
  criadoEm: z.iso.datetime(),
  itens: z.array(itemFichaSchema),
});
export type VersaoFicha = z.infer<typeof versaoFichaSchema>;

/** Uma ficha com a sua versão MAIS RECENTE */
export const fichaSchema = z.object({
  id: z.uuid(),
  alunoId: z.uuid(),
  nome: z.string(),
  instrutor: z.object({ id: z.uuid(), nome: z.string() }),
  versao: versaoFichaSchema,
});
export type Ficha = z.infer<typeof fichaSchema>;
