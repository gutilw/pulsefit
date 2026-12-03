import { cpfValido, hojeEmBrasilia, idadeEm, somenteDigitos } from '@pulsefit/domain';
import { z } from 'zod';
import { usuarioPublicoSchema } from './auth.ts';

export const IDADE_MINIMA_ALUNO = 16;

/**
 * Dados para cadastrar um aluno (POST /alunos).
 * Cria o login (e-mail + senha) e a ficha do aluno ao mesmo tempo.
 */
export const criarAlunoSchema = z.object({
  nome: z.string().trim().min(3, 'Informe o nome completo'),
  email: z.string().trim().toLowerCase().pipe(z.email('E-mail inválido')),
  senha: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres'),
  // Aceita "529.982.247-25" ou "52998224725"; guarda só os números
  cpf: z.string().transform(somenteDigitos).refine(cpfValido, 'CPF inválido'),
  // "AAAA-MM-DD"; vira uma data
  nascimento: z.iso
    .date('Use o formato AAAA-MM-DD')
    .refine((d) => d <= hojeEmBrasilia(), 'A data de nascimento não pode ser no futuro')
    .refine(
      // (se o formato já estiver errado, quem reclama é a checagem de cima)
      (d) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || idadeEm(d, hojeEmBrasilia()) >= IDADE_MINIMA_ALUNO,
      `O aluno precisa ter pelo menos ${IDADE_MINIMA_ALUNO} anos`,
    )
    .transform((d) => new Date(d)),
  // Aceita "(11) 98765-4321"; guarda só os números (DDD + número)
  telefone: z
    .string()
    .transform(somenteDigitos)
    .refine((t) => t.length === 10 || t.length === 11, 'Telefone com DDD: 10 ou 11 números'),
  /** Link da foto do aluno (opcional) */
  fotoUrl: z.url('Link da foto inválido').nullable().default(null),
});

export type CriarAluno = z.infer<typeof criarAlunoSchema>;

/** Como um aluno VOLTA da API (nunca com a senha). */
export const alunoSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  cpf: z.string().length(11),
  nascimento: z.iso.datetime(),
  telefone: z.string(),
  fotoUrl: z.string().nullable(),
  usuario: usuarioPublicoSchema,
  criadoEm: z.iso.datetime(),
  atualizadoEm: z.iso.datetime(),
});

export type Aluno = z.infer<typeof alunoSchema>;

/** GET /alunos/resumo: só o necessário para escolher um aluno numa lista (sem CPF, telefone...) */
export const alunoResumoSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
});
export type AlunoResumo = z.infer<typeof alunoResumoSchema>;
