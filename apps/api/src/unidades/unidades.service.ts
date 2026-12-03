import { Injectable, NotFoundException } from '@nestjs/common';
import type { CriarUnidade, SalvarEndereco, SalvarHorarios } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';

// O que buscar junto com a unidade: o endereço e a semana (de segunda a domingo).
// omit: true = deixa de fora (o id interno não interessa a quem usa a API)
const SEM_ID = { id: true, unidadeId: true } as const;
const DETALHES = {
  endereco: { omit: SEM_ID },
  horarios: { omit: SEM_ID, orderBy: { diaDaSemana: 'asc' } },
} as const;

@Injectable()
export class UnidadesService {
  constructor(private readonly prisma: PrismaService) {}

  // Busca TODAS as unidades, em ordem alfabética de nome, com endereço e horários
  listar() {
    return this.prisma.unidade.findMany({ orderBy: { nome: 'asc' }, include: DETALHES });
  }

  // Grava uma unidade nova no banco
  criar(dados: CriarUnidade) {
    return this.prisma.unidade.create({ data: dados });
  }

  /** PUT /unidades/:id/endereco — "upsert": cria se não tem, atualiza se já tem */
  async salvarEndereco(unidadeId: string, dados: SalvarEndereco) {
    await this.garantirQueExiste(unidadeId);
    return this.prisma.endereco.upsert({
      where: { unidadeId },
      create: { unidadeId, ...dados },
      update: dados,
      omit: { id: true, unidadeId: true },
    });
  }

  /**
   * PUT /unidades/:id/horarios — troca a semana INTEIRA: apaga os horários antigos e grava
   * os novos, tudo numa transação (ou entra tudo, ou nada muda). Dia que não veio = fechado.
   */
  async salvarHorarios(unidadeId: string, { horarios }: SalvarHorarios) {
    await this.garantirQueExiste(unidadeId);
    return this.prisma.$transaction(async (tx) => {
      await tx.horarioFuncionamento.deleteMany({ where: { unidadeId } });
      await tx.horarioFuncionamento.createMany({
        data: horarios.map((h) => ({ ...h, unidadeId })),
      });
      return tx.horarioFuncionamento.findMany({
        where: { unidadeId },
        orderBy: { diaDaSemana: 'asc' },
        omit: { id: true, unidadeId: true },
      });
    });
  }

  private async garantirQueExiste(unidadeId: string) {
    const unidade = await this.prisma.unidade.findUnique({ where: { id: unidadeId } });
    if (!unidade) throw new NotFoundException('Unidade não encontrada');
  }
}
