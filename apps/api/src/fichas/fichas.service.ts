import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CriarFicha, Ficha, ItemFichaEntrada, NovaVersaoFicha } from '@pulsefit/contracts';
import { hojeEmBrasilia } from '@pulsefit/domain';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * O que buscar junto com a ficha: o instrutor e UMA versão (a mais recente),
 * com os exercícios em ordem. `qual` escolhe uma versão específica.
 */
function incluirVersao(qual: Prisma.FichaVersaoWhereInput = {}) {
  return {
    instrutor: { select: { id: true, nome: true } },
    versoes: {
      where: qual,
      orderBy: { numero: 'desc' },
      take: 1,
      include: {
        itens: {
          orderBy: { ordem: 'asc' },
          include: { exercicio: { select: { id: true, nome: true, grupoMuscular: true } } },
        },
      },
    },
  } satisfies Prisma.FichaTreinoInclude;
}

type FichaDoBanco = Prisma.FichaTreinoGetPayload<{ include: ReturnType<typeof incluirVersao> }>;

/** Transforma o que veio do banco no formato combinado no contrato (Ficha) */
function paraFicha(ficha: FichaDoBanco): Ficha {
  const versao = ficha.versoes[0]!;
  return {
    id: ficha.id,
    alunoId: ficha.alunoId,
    nome: ficha.nome,
    instrutor: ficha.instrutor,
    versao: {
      id: versao.id,
      numero: versao.numero,
      validaAte: versao.validaAte.toISOString().slice(0, 10), // "2026-12-31"
      observacoes: versao.observacoes,
      criadoEm: versao.criadoEm.toISOString(),
      itens: versao.itens.map((item) => ({
        id: item.id,
        ordem: item.ordem,
        exercicio: item.exercicio,
        series: item.series,
        repeticoes: item.repeticoes,
        cargaKg: item.cargaKg,
        descansoSegundos: item.descansoSegundos,
        observacoes: item.observacoes,
      })),
    },
  };
}

@Injectable()
export class FichasService {
  constructor(private readonly prisma: PrismaService) {}

  /** POST /fichas — o instrutor cria a ficha de um aluno (nasce com a versão 1) */
  async criar(usuarioId: string, dados: CriarFicha): Promise<Ficha> {
    const instrutor = await this.prisma.instrutor.findUnique({ where: { usuarioId } });
    if (!instrutor) throw new NotFoundException('Cadastro de instrutor não encontrado');
    this.conferirValidade(dados.validaAte);
    const aluno = await this.prisma.aluno.findUnique({ where: { id: dados.alunoId } });
    if (!aluno) throw new NotFoundException('Aluno não encontrado');
    await this.conferirExercicios(dados.itens);

    const ficha = await this.prisma.fichaTreino.create({
      data: {
        alunoId: dados.alunoId,
        instrutorId: instrutor.id,
        nome: dados.nome,
        versoes: { create: { numero: 1, ...this.dadosDaVersao(dados) } },
      },
      include: incluirVersao(),
    });
    return paraFicha(ficha);
  }

  /**
   * POST /fichas/:id/versoes — "editar" a ficha.
   * NADA é alterado: cria a versão seguinte. Quem treinou com a versão antiga
   * (até offline) continua apontando para ela, então nenhum registro se perde.
   */
  async novaVersao(fichaId: string, dados: NovaVersaoFicha): Promise<Ficha> {
    this.conferirValidade(dados.validaAte);
    await this.conferirExercicios(dados.itens);

    const versaoId = await this.prisma.$transaction(async (tx) => {
      // 🔒 Trava a ficha: se dois instrutores salvarem juntos, o segundo espera
      // o primeiro terminar e então vira a versão seguinte (2 e 3, nunca 2 e 2)
      const travada = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "FichaTreino" WHERE "id" = ${fichaId}::uuid FOR UPDATE
      `;
      if (travada.length === 0) throw new NotFoundException('Ficha não encontrada');

      const ultima = await tx.fichaVersao.findFirst({
        where: { fichaId },
        orderBy: { numero: 'desc' },
      });
      const versao = await tx.fichaVersao.create({
        data: { fichaId, numero: (ultima?.numero ?? 0) + 1, ...this.dadosDaVersao(dados) },
      });
      await tx.fichaTreino.update({ where: { id: fichaId }, data: { atualizadoEm: new Date() } });
      return versao.id;
    });

    // Devolve a ficha com a versão que ESTE pedido criou
    const ficha = await this.prisma.fichaTreino.findUniqueOrThrow({
      where: { id: fichaId },
      include: incluirVersao({ id: versaoId }),
    });
    return paraFicha(ficha);
  }

  /** GET /fichas/minhas — as fichas do aluno logado que ainda estão na validade */
  async minhas(usuarioId: string): Promise<Ficha[]> {
    const fichas = await this.prisma.fichaTreino.findMany({
      where: { aluno: { usuarioId } },
      include: incluirVersao(),
      orderBy: { nome: 'asc' },
    });
    const hoje = hojeEmBrasilia();
    return fichas.map(paraFicha).filter((ficha) => ficha.versao.validaAte >= hoje);
  }

  /** GET /fichas?alunoId= — todas as fichas de um aluno (inclusive vencidas), para o instrutor */
  async doAluno(alunoId: string): Promise<Ficha[]> {
    const fichas = await this.prisma.fichaTreino.findMany({
      where: { alunoId },
      include: incluirVersao(),
      orderBy: { nome: 'asc' },
    });
    return fichas.map(paraFicha);
  }

  // ─────────── ajudantes ───────────

  /** Os dados de uma versão nova, prontos para o Prisma (a ordem é a posição na lista) */
  private dadosDaVersao(dados: NovaVersaoFicha) {
    return {
      validaAte: new Date(dados.validaAte),
      observacoes: dados.observacoes,
      itens: { create: dados.itens.map((item, i) => ({ ...item, ordem: i + 1 })) },
    };
  }

  private conferirValidade(validaAte: string) {
    if (validaAte < hojeEmBrasilia()) {
      throw new BadRequestException('A validade da ficha precisa ser hoje ou depois');
    }
  }

  private async conferirExercicios(itens: ItemFichaEntrada[]) {
    const ids = [...new Set(itens.map((item) => item.exercicioId))];
    const encontrados = await this.prisma.exercicio.count({ where: { id: { in: ids } } });
    if (encontrados !== ids.length) throw new NotFoundException('Exercício não encontrado');
  }
}
