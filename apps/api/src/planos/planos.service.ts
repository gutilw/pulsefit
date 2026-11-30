import { Injectable } from '@nestjs/common';
import type { CriarPlano } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PlanosService {
  constructor(private readonly prisma: PrismaService) {}

  // Busca os planos ATIVOS, do mais barato para o mais caro
  listar() {
    return this.prisma.plano.findMany({
      where: { ativo: true },
      orderBy: { valorMensalCentavos: 'asc' },
    });
  }

  // Grava um plano novo no banco
  criar(dados: CriarPlano) {
    return this.prisma.plano.create({ data: dados });
  }
}
