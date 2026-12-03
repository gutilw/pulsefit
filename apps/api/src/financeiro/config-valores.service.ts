import { Injectable } from '@nestjs/common';
import type { ChaveValor, NovoValor, Valor } from '@pulsefit/contracts';
import { hojeEmBrasilia } from '@pulsefit/domain';
import type { ConfigValor } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type ChaveConfig = ChaveValor;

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

  /** GET /financeiro/valores — o histórico, do mais novo para o mais antigo */
  async historico(): Promise<Valor[]> {
    const linhas = await this.prisma.configValor.findMany({
      orderBy: [{ chave: 'asc' }, { vigenteDesde: 'desc' }],
    });
    const hoje = hojeEmBrasilia();
    // Como vem do mais novo para o mais antigo, o que vale hoje é a PRIMEIRA linha
    // de cada chave que já começou a valer (as de datas futuras são reajustes agendados)
    const chavesJaMarcadas = new Set<string>();
    return linhas.map((linha) => {
      const vigenteAgora = diaDe(linha) <= hoje && !chavesJaMarcadas.has(linha.chave);
      if (vigenteAgora) chavesJaMarcadas.add(linha.chave);
      return paraValor(linha, vigenteAgora);
    });
  }

  /**
   * POST /financeiro/valores — um reajuste. É sempre uma linha NOVA: as cobranças já
   * geradas guardaram o valor da época e não mudam. Dois reajustes no mesmo dia: 409.
   */
  async reajustar(dados: NovoValor): Promise<Valor> {
    const linha = await this.prisma.configValor.create({
      data: { ...dados, vigenteDesde: new Date(dados.vigenteDesde) },
    });
    // O reajuste nunca é no passado: ele só vale agora se começa HOJE
    return paraValor(linha, diaDe(linha) === hojeEmBrasilia());
  }
}

/** "2026-12-31" (a coluna é só data, sem hora) */
const diaDe = (linha: ConfigValor) => linha.vigenteDesde.toISOString().slice(0, 10);

function paraValor(linha: ConfigValor, vigenteAgora: boolean): Valor {
  return {
    id: linha.id,
    chave: linha.chave as ChaveValor,
    valorCentavos: linha.valorCentavos,
    vigenteDesde: diaDe(linha),
    vigenteAgora,
  };
}
