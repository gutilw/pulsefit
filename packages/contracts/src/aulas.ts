import { cpfValido, somenteDigitos } from '@pulsefit/domain';
import { z } from 'zod';

// ───────────────────────── Modalidade ─────────────────────────

export const nivelModalidadeSchema = z.enum(['INICIANTE', 'INTERMEDIARIO', 'AVANCADO'], {
  error: 'Nível: INICIANTE, INTERMEDIARIO ou AVANCADO',
});

export const criarModalidadeSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome da modalidade'),
  descricao: z.string().trim().min(1).nullable().default(null),
  nivel: nivelModalidadeSchema,
});
export type CriarModalidade = z.infer<typeof criarModalidadeSchema>;

// ───────────────────────── Sala ─────────────────────────

export const criarSalaSchema = z.object({
  unidadeId: z.uuid('Unidade inválida'),
  nome: z.string().trim().min(1, 'Informe o nome da sala'),
  capacidade: z.number().int().positive('A capacidade precisa ser maior que zero'),
});
export type CriarSala = z.infer<typeof criarSalaSchema>;

// ───────────────────────── Instrutor ─────────────────────────

export const criarInstrutorSchema = z.object({
  nome: z.string().trim().min(3, 'Informe o nome completo'),
  email: z.string().trim().toLowerCase().pipe(z.email('E-mail inválido')),
  senha: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres'),
  cpf: z.string().transform(somenteDigitos).refine(cpfValido, 'CPF inválido'),
  // Ex.: "012345-G/SP"
  cref: z.string().trim().toUpperCase().min(4, 'Informe o CREF'),
  modalidadeIds: z
    .array(z.uuid('Modalidade inválida'))
    .min(1, 'O instrutor precisa dar pelo menos uma modalidade'),
});
export type CriarInstrutor = z.infer<typeof criarInstrutorSchema>;

// ───────────────────────── Aula ─────────────────────────

/** Data e hora COM fuso, ex.: "2026-12-30T19:00:00-03:00" */
const dataHoraComFuso = z.iso.datetime({
  offset: true,
  error: 'Use data e hora com fuso, ex.: 2026-12-30T19:00:00-03:00',
});

export const criarAulaSchema = z.object({
  modalidadeId: z.uuid('Modalidade inválida'),
  instrutorId: z.uuid('Instrutor inválido'),
  salaId: z.uuid('Sala inválida'),
  inicio: dataHoraComFuso,
  duracaoMin: z
    .number()
    .int()
    .min(15, 'A aula precisa ter pelo menos 15 minutos')
    .max(240, 'A aula pode ter no máximo 4 horas'),
  vagas: z.number().int().positive('A aula precisa ter pelo menos 1 vaga'),
});
export type CriarAula = z.infer<typeof criarAulaSchema>;

/** Uma série: "toda terça e quinta às 19h, de tal dia até tal dia" (POST /aulas/serie) */
export const LIMITE_AULAS_POR_SERIE = 200;

export const criarSerieSchema = z
  .object({
    modalidadeId: z.uuid('Modalidade inválida'),
    instrutorId: z.uuid('Instrutor inválido'),
    salaId: z.uuid('Sala inválida'),
    // 0 = domingo ... 6 = sábado
    diasDaSemana: z
      .array(z.number().int().min(0).max(6), { error: 'Dias da semana: números de 0 a 6' })
      .min(1, 'Escolha pelo menos um dia da semana')
      .refine((dias) => new Set(dias).size === dias.length, 'Dia da semana repetido'),
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, ex.: 19:00'),
    de: z.iso.date('Use AAAA-MM-DD'),
    ate: z.iso.date('Use AAAA-MM-DD'),
    duracaoMin: z.number().int().min(15).max(240),
    vagas: z.number().int().positive(),
  })
  .refine((s) => s.ate >= s.de, { message: 'A data final vem antes da inicial', path: ['ate'] });
export type CriarSerie = z.infer<typeof criarSerieSchema>;

export const aulaSchema = z.object({
  id: z.uuid(),
  modalidadeId: z.uuid(),
  instrutorId: z.uuid(),
  salaId: z.uuid(),
  serieId: z.uuid().nullable(),
  inicio: z.iso.datetime(),
  fim: z.iso.datetime(),
  vagas: z.number().int(),
  vagasOcupadas: z.number().int(),
  canceladaEm: z.iso.datetime().nullable(),
});
export type Aula = z.infer<typeof aulaSchema>;

/** Filtros da grade de aulas (GET /aulas?unidadeId=...&de=AAAA-MM-DD&ate=AAAA-MM-DD) */
export const filtroGradeSchema = z.object({
  unidadeId: z.uuid('Unidade inválida').optional(),
  de: z.iso.date('Use AAAA-MM-DD').optional(),
  ate: z.iso.date('Use AAAA-MM-DD').optional(),
});
export type FiltroGrade = z.infer<typeof filtroGradeSchema>;

/** Uma linha da grade: a aula com nomes e vagas restantes */
export const aulaNaGradeSchema = aulaSchema.extend({
  vagasRestantes: z.number().int(),
  modalidade: z.object({ id: z.uuid(), nome: z.string(), nivel: nivelModalidadeSchema }),
  instrutor: z.object({ id: z.uuid(), nome: z.string() }),
  sala: z.object({ id: z.uuid(), nome: z.string(), unidadeId: z.uuid() }),
});
export type AulaNaGrade = z.infer<typeof aulaNaGradeSchema>;
