import { z } from 'zod';
import { exercicioSchema } from './treinos.ts';

// Os números da URL chegam como texto ("?dias=30"): z.coerce transforma em número

// ───────────────────────── Horários de pico (heatmap) ─────────────────────────

/** GET /relatorios/picos?unidadeId=...&semanas=8 */
export const picosQuerySchema = z.object({
  unidadeId: z.uuid('Unidade inválida'),
  semanas: z.coerce.number().int().min(1).max(52).default(8),
});
export type PicosQuery = z.infer<typeof picosQuerySchema>;

/** Um quadradinho do mapa de calor: quantas entradas naquele dia da semana e hora */
export const celulaDePicoSchema = z.object({
  /** 1 = segunda ... 7 = domingo (padrão ISO) */
  diaDaSemana: z.number().int().min(1).max(7),
  /** 0 a 23, no horário de Brasília */
  hora: z.number().int().min(0).max(23),
  checkins: z.number().int().positive(),
});
export type CelulaDePico = z.infer<typeof celulaDePicoSchema>;

export const picosSchema = z.object({
  unidadeId: z.uuid(),
  semanas: z.number().int(),
  /** Só as combinações com pelo menos 1 entrada (o resto é zero) */
  celulas: z.array(celulaDePicoSchema),
});
export type Picos = z.infer<typeof picosSchema>;

// ───────────────────────── Modalidades mais procuradas ─────────────────────────

/** ?dias=30 → aulas a partir de 30 dias atrás (inclui as próximas) */
export const periodoQuerySchema = z.object({
  dias: z.coerce.number().int().min(1).max(365).default(30),
});
export type PeriodoQuery = z.infer<typeof periodoQuerySchema>;

export const modalidadeProcuradaSchema = z.object({
  modalidadeId: z.uuid(),
  nome: z.string(),
  /** Reservas feitas (com vaga ou na fila), sem contar as canceladas */
  reservas: z.number().int().nonnegative(),
  /** Quantas dessas estão na lista de espera: procura maior que a oferta */
  naFila: z.number().int().nonnegative(),
});
export type ModalidadeProcurada = z.infer<typeof modalidadeProcuradaSchema>;

// ───────────────────────── Ocupação das aulas ─────────────────────────

export const ocupacaoItemSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  /** Aulas que já aconteceram no período (as canceladas não contam) */
  aulas: z.number().int().nonnegative(),
  /** Média de (vagas ocupadas ÷ vagas), de 0 a 1. Ex.: 0.75 = 75% */
  ocupacaoMedia: z.number().min(0).max(1),
});
export type OcupacaoItem = z.infer<typeof ocupacaoItemSchema>;

export const ocupacaoSchema = z.object({
  porModalidade: z.array(ocupacaoItemSchema),
  porInstrutor: z.array(ocupacaoItemSchema),
});
export type Ocupacao = z.infer<typeof ocupacaoSchema>;

// ───────────────────────── Inadimplência ─────────────────────────

export const inadimplenciaSchema = z.object({
  /** Soma do valor original das mensalidades em aberto e já vencidas */
  valorEmAbertoCentavos: z.number().int().nonnegative(),
  mensalidadesVencidas: z.number().int().nonnegative(),
  /** Alunos com assinatura ATIVA ou SUSPENSA (a base do percentual) */
  alunosComAssinatura: z.number().int().nonnegative(),
  alunosSuspensos: z.number().int().nonnegative(),
  /** De 0 a 100, com 1 casa decimal */
  percentualSuspensos: z.number().min(0).max(100),
});
export type Inadimplencia = z.infer<typeof inadimplenciaSchema>;

// ───────────────────────── Evolução de carga ─────────────────────────

/** GET /relatorios/evolucao-carga?exercicioId=...(&alunoId=... para instrutor e admin) */
export const evolucaoCargaQuerySchema = z.object({
  exercicioId: z.uuid('Exercício inválido'),
  alunoId: z.uuid('Aluno inválido').optional(),
});
export type EvolucaoCargaQuery = z.infer<typeof evolucaoCargaQuerySchema>;

export const pontoDeCargaSchema = z.object({
  /** O dia do treino (calendário de Brasília) */
  dia: z.iso.date(),
  /** A maior carga usada naquele exercício, naquele dia */
  cargaMaximaKg: z.number().nonnegative(),
  /** Repetições feitas na série com a maior carga */
  repeticoes: z.number().int().nonnegative(),
});
export type PontoDeCarga = z.infer<typeof pontoDeCargaSchema>;

export const evolucaoCargaSchema = z.object({
  exercicio: exercicioSchema,
  pontos: z.array(pontoDeCargaSchema),
});
export type EvolucaoCarga = z.infer<typeof evolucaoCargaSchema>;

/**
 * GET /relatorios/exercicios-feitos(?alunoId=...): os exercícios em que o aluno já registrou
 * alguma série (para escolher qual gráfico ver). O aluno vê os dele; instrutor e admin passam o alunoId.
 */
export const exerciciosFeitosQuerySchema = z.object({
  alunoId: z.uuid('Aluno inválido').optional(),
});
export type ExerciciosFeitosQuery = z.infer<typeof exerciciosFeitosQuerySchema>;
