import { Injectable } from '@nestjs/common';
import type { CriarUnidade } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UnidadesService {
  constructor(private readonly prisma: PrismaService) {}

  // Busca TODAS as unidades, em ordem alfabética de nome
  listar() {
    return this.prisma.unidade.findMany({ orderBy: { nome: 'asc' } });
  }

  // Grava uma unidade nova no banco
  criar(dados: CriarUnidade) {
    return this.prisma.unidade.create({ data: dados });
  }
}
