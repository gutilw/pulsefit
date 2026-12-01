import { Injectable, NotFoundException } from '@nestjs/common';
import type { CriarSala } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SalasService {
  constructor(private readonly prisma: PrismaService) {}

  listar(unidadeId?: string) {
    return this.prisma.sala.findMany({
      where: unidadeId ? { unidadeId } : {},
      orderBy: [{ unidadeId: 'asc' }, { nome: 'asc' }],
    });
  }

  async criar(dados: CriarSala) {
    const unidade = await this.prisma.unidade.findUnique({ where: { id: dados.unidadeId } });
    if (!unidade) throw new NotFoundException('Unidade não encontrada');
    return this.prisma.sala.create({ data: dados });
  }
}
