import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AlunoDaTurma, AulaDoInstrutor, Turma } from '@pulsefit/contracts';
import { hojeEmBrasilia } from '@pulsefit/domain';
import type { DadosDoToken } from '../auth/token.service';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/** O que buscar junto com a aula: modalidade, sala e quantos estão na fila */
const RESUMO_DA_AULA = {
  modalidade: { select: { nome: true } },
  sala: { select: { nome: true } },
  _count: { select: { reservas: { where: { status: 'ESPERA' } } } },
} satisfies Prisma.AulaInclude;

type AulaComResumo = Prisma.AulaGetPayload<{ include: typeof RESUMO_DA_AULA }>;

/** Do formato do banco para o do contrato */
function paraAula(aula: AulaComResumo): AulaDoInstrutor {
  return {
    id: aula.id,
    inicio: aula.inicio.toISOString(),
    fim: aula.fim.toISOString(),
    vagas: aula.vagas,
    vagasOcupadas: aula.vagasOcupadas,
    naFila: aula._count.reservas,
    modalidade: aula.modalidade,
    sala: aula.sala,
  };
}

@Injectable()
export class TurmasService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /turmas — as aulas do instrutor logado, de hoje (desde a meia-noite) até 7 dias */
  async minhas(usuarioId: string): Promise<AulaDoInstrutor[]> {
    const instrutor = await this.prisma.instrutor.findUnique({ where: { usuarioId } });
    if (!instrutor) throw new NotFoundException('Cadastro de instrutor não encontrado');

    const desde = new Date(`${hojeEmBrasilia()}T00:00:00-03:00`);
    const aulas = await this.prisma.aula.findMany({
      where: {
        instrutorId: instrutor.id,
        canceladaEm: null,
        inicio: { gte: desde, lt: new Date(desde.getTime() + 8 * UM_DIA_MS) },
      },
      orderBy: { inicio: 'asc' },
      include: RESUMO_DA_AULA,
    });
    return aulas.map(paraAula);
  }

  /**
   * GET /turmas/:aulaId — quem está na aula.
   * O instrutor só vê as aulas DELE; o admin vê qualquer uma.
   */
  async turma(usuario: DadosDoToken, aulaId: string): Promise<Turma> {
    const aula = await this.prisma.aula.findUnique({
      where: { id: aulaId },
      include: {
        ...RESUMO_DA_AULA,
        instrutor: { select: { usuarioId: true } },
        reservas: {
          where: { status: { not: 'CANCELADA' } },
          include: { aluno: { select: { nome: true } } },
          orderBy: { ordem: 'asc' }, // ordem de chegada
        },
      },
    });
    if (!aula) throw new NotFoundException('Aula não encontrada');
    if (usuario.perfil === 'INSTRUTOR' && aula.instrutor.usuarioId !== usuario.sub) {
      throw new ForbiddenException('Esta aula é de outro instrutor');
    }

    const paraAluno = (r: (typeof aula.reservas)[number], posicaoNaFila: number | null) => ({
      reservaId: r.id,
      alunoId: r.alunoId,
      nome: r.aluno.nome,
      status: r.status,
      posicaoNaFila,
    });
    // Primeiro quem tem vaga (em ordem alfabética), depois a fila (na ordem de chegada)
    const comVaga = aula.reservas
      .filter((r) => r.status !== 'ESPERA')
      .sort((a, b) => a.aluno.nome.localeCompare(b.aluno.nome, 'pt-BR'))
      .map((r) => paraAluno(r, null));
    const fila = aula.reservas
      .filter((r) => r.status === 'ESPERA')
      .map((r, i) => paraAluno(r, i + 1));

    const alunos: AlunoDaTurma[] = [...comVaga, ...fila];
    return { aula: paraAula(aula), alunos };
  }
}
