import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  LIMITE_AULAS_POR_SERIE,
  type CriarAula,
  type CriarSerie,
  type FiltroGrade,
} from '@pulsefit/contracts';
import { gerarHorariosDaSerie, hojeEmBrasilia, somarDias, vagasRestantes } from '@pulsefit/domain';
import { PrismaService } from '../prisma/prisma.service';

/** Meia-noite de um dia em Brasília (o Brasil não tem mais horário de verão: sempre -03:00) */
const meiaNoiteEmBrasilia = (dia: string) => new Date(`${dia}T00:00:00-03:00`);

export interface EncaixeDaAula {
  modalidadeId: string;
  instrutorId: string;
  salaId: string;
  vagas: number;
}

@Injectable()
export class AulasService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Confere se a aula "encaixa": modalidade, instrutor e sala existem,
   * o instrutor dá aquela modalidade e a sala comporta as vagas.
   * (O conflito de HORÁRIO quem barra é o próprio banco.)
   */
  async conferirEncaixe(dados: EncaixeDaAula) {
    const [modalidade, instrutor, sala] = await Promise.all([
      this.prisma.modalidade.findUnique({ where: { id: dados.modalidadeId } }),
      this.prisma.instrutor.findUnique({
        where: { id: dados.instrutorId },
        include: { modalidades: { select: { id: true } } },
      }),
      this.prisma.sala.findUnique({ where: { id: dados.salaId } }),
    ]);
    if (!modalidade) throw new NotFoundException('Modalidade não encontrada');
    if (!instrutor) throw new NotFoundException('Instrutor não encontrado');
    if (!sala) throw new NotFoundException('Sala não encontrada');

    if (!instrutor.modalidades.some((m) => m.id === modalidade.id)) {
      throw new BadRequestException(`${instrutor.nome} não dá aulas de ${modalidade.nome}`);
    }
    if (dados.vagas > sala.capacidade) {
      throw new BadRequestException(`A ${sala.nome} comporta no máximo ${sala.capacidade} pessoas`);
    }
  }

  async criar(dados: CriarAula) {
    const inicio = new Date(dados.inicio);
    if (inicio <= new Date()) throw new BadRequestException('A aula precisa ser no futuro');

    await this.conferirEncaixe(dados);

    return this.prisma.aula.create({
      data: {
        modalidadeId: dados.modalidadeId,
        instrutorId: dados.instrutorId,
        salaId: dados.salaId,
        vagas: dados.vagas,
        inicio,
        fim: new Date(inicio.getTime() + dados.duracaoMin * 60_000),
      },
    });
  }

  /**
   * Série recorrente ("toda terça e quinta às 19h por 3 meses").
   * Os horários vêm da função do domínio gerarHorariosDaSerie.
   * TUDO OU NADA: todas as aulas são gravadas num único comando; se UMA der conflito
   * de horário, o banco recusa o comando inteiro e nenhuma aula da série é criada.
   */
  async criarSerie(dados: CriarSerie) {
    const horarios = gerarHorariosDaSerie(dados);
    if (horarios.length === 0) {
      throw new BadRequestException('Nenhum dia do período cai nos dias da semana escolhidos');
    }
    if (horarios.length > LIMITE_AULAS_POR_SERIE) {
      throw new BadRequestException(
        `Uma série pode ter no máximo ${LIMITE_AULAS_POR_SERIE} aulas (esta teria ${horarios.length})`,
      );
    }
    if (new Date(horarios[0]!) <= new Date()) {
      throw new BadRequestException('A primeira aula da série precisa ser no futuro');
    }

    await this.conferirEncaixe(dados);

    const serieId = randomUUID();
    await this.prisma.aula.createMany({
      data: horarios.map((horario) => {
        const inicio = new Date(horario);
        return {
          serieId,
          modalidadeId: dados.modalidadeId,
          instrutorId: dados.instrutorId,
          salaId: dados.salaId,
          vagas: dados.vagas,
          inicio,
          fim: new Date(inicio.getTime() + dados.duracaoMin * 60_000),
        };
      }),
    });

    const aulas = await this.prisma.aula.findMany({
      where: { serieId },
      orderBy: { inicio: 'asc' },
    });
    return { serieId, quantidade: aulas.length, aulas };
  }

  /** A grade: aulas não canceladas no período (padrão: hoje + 7 dias), da mais cedo para a mais tarde */
  async grade(filtro: FiltroGrade) {
    const de = filtro.de ?? hojeEmBrasilia();
    const ate = filtro.ate ?? somarDias(de, 7);

    const aulas = await this.prisma.aula.findMany({
      where: {
        canceladaEm: null,
        inicio: { gte: meiaNoiteEmBrasilia(de), lt: meiaNoiteEmBrasilia(somarDias(ate, 1)) },
        ...(filtro.unidadeId ? { sala: { unidadeId: filtro.unidadeId } } : {}),
      },
      orderBy: { inicio: 'asc' },
      include: {
        modalidade: { select: { id: true, nome: true, nivel: true } },
        instrutor: { select: { id: true, nome: true } },
        sala: { select: { id: true, nome: true, unidadeId: true } },
      },
    });

    return aulas.map((aula) => ({
      ...aula,
      vagasRestantes: vagasRestantes(aula.vagas, aula.vagasOcupadas),
    }));
  }
}
