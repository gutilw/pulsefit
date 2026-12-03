import { z } from 'zod';
import { statusReservaSchema } from './reservas.ts';

/** GET /turmas — uma aula do instrutor logado (hoje e os próximos 7 dias) */
export const aulaDoInstrutorSchema = z.object({
  id: z.uuid(),
  inicio: z.iso.datetime(),
  fim: z.iso.datetime(),
  vagas: z.number().int(),
  vagasOcupadas: z.number().int(),
  /** Quantos estão na lista de espera */
  naFila: z.number().int().nonnegative(),
  modalidade: z.object({ nome: z.string() }),
  sala: z.object({ nome: z.string() }),
});
export type AulaDoInstrutor = z.infer<typeof aulaDoInstrutorSchema>;

/** Um aluno inscrito numa aula (com vaga, ou na fila) */
export const alunoDaTurmaSchema = z.object({
  reservaId: z.uuid(),
  alunoId: z.uuid(),
  nome: z.string(),
  status: statusReservaSchema,
  /** Só para quem está na fila: 1 = o próximo a ganhar vaga */
  posicaoNaFila: z.number().int().positive().nullable(),
});
export type AlunoDaTurma = z.infer<typeof alunoDaTurmaSchema>;

/** GET /turmas/:aulaId — a aula e quem está nela (primeiro quem tem vaga, depois a fila) */
export const turmaSchema = z.object({
  aula: aulaDoInstrutorSchema,
  alunos: z.array(alunoDaTurmaSchema),
});
export type Turma = z.infer<typeof turmaSchema>;
