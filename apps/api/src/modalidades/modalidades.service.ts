import { Injectable } from '@nestjs/common';
import type { CriarModalidade } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ModalidadesService {
  constructor(private readonly prisma: PrismaService) {}

  listar() {
    return this.prisma.modalidade.findMany({ orderBy: { nome: 'asc' } });
  }

  criar(dados: CriarModalidade) {
    return this.prisma.modalidade.create({ data: dados });
  }
}
