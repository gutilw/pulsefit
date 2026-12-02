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

// ───────────────────────── Execução: o aluno registra o treino (offline) ─────────────────────────

/** Uma série que o aluno fez: qual exercício da ficha, qual série, quantas repetições e com quanto peso */
export const serieExecutadaEntradaSchema = z.object({
  itemId: z.uuid('Exercício da ficha inválido'),
  numero: z.number().int().min(1),
  repeticoes: z.number().int().min(0).max(100),
  cargaKg: z.number().min(0).max(500),
});
export type SerieExecutadaEntrada = z.infer<typeof serieExecutadaEntradaSchema>;

/** Um treino feito, como o celular guardou (o clientId é criado NO CELULAR) */
export const execucaoEntradaSchema = z.object({
  clientId: z.uuid('clientId inválido'),
  versaoId: z.uuid('Versão da ficha inválida'),
  feitoEm: z.iso.datetime({ offset: true }),
  series: z.array(serieExecutadaEntradaSchema).min(1, 'Registre pelo menos uma série').max(300),
});
export type ExecucaoEntrada = z.infer<typeof execucaoEntradaSchema>;

/** POST /execucoes/sync — o lote de treinos que estava esperando internet */
export const sincronizarExecucoesSchema = z.object({
  execucoes: z.array(execucaoEntradaSchema).min(1).max(50),
});
export type SincronizarExecucoes = z.infer<typeof sincronizarExecucoesSchema>;

/**
 * O que aconteceu com cada treino do lote:
 * - SALVA: entrou agora
 * - JA_EXISTIA: já tinha chegado antes (envio repetido) — o celular pode apagar da fila
 * - REJEITADA: tem algo errado nele (motivo explica) — não adianta reenviar
 */
export const statusSyncSchema = z.enum(['SALVA', 'JA_EXISTIA', 'REJEITADA']);
export type StatusSync = z.infer<typeof statusSyncSchema>;

export const resultadoSyncSchema = z.object({
  resultados: z.array(
    z.object({
      clientId: z.uuid(),
      status: statusSyncSchema,
      motivo: z.string().nullable(),
    }),
  ),
});
export type ResultadoSync = z.infer<typeof resultadoSyncSchema>;
