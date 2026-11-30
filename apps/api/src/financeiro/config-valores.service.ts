import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type ChaveConfig = 'TAXA_MATRICULA';

/**
 * "Consultor de preços": valores que mudam com o tempo (ex.: taxa de matrícula).
 * Cada reajuste é uma linha nova com a data em que passa a valer.
 */
@Injectable()
export class ConfigValoresService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Valor que estava valendo na data pedida ("AAAA-MM-DD"):
   * a linha mais recente cuja vigência já tinha começado.
   */
  async valorVigente(chave: ChaveConfig, data: string): Promise<number> {
    const config = await this.prisma.configValor.findFirst({
      where: { chave, vigenteDesde: { lte: new Date(data) } },
      orderBy: { vigenteDesde: 'desc' },
    });
    if (!config) throw new Error(`Nenhum valor de ${chave} vigente em ${data}`);
    return config.valorCentavos;
  }
}
