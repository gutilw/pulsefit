import { Injectable, NotFoundException } from '@nestjs/common';
import type { ExecucaoEntrada, ResultadoSync, SincronizarExecucoes } from '@pulsefit/contracts';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type Resultado = ResultadoSync['resultados'][number];

/** Tolerância para o relógio do celular estar um pouco adiantado */
const CINCO_MINUTOS = 5 * 60_000;

@Injectable()
export class ExecucoesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * POST /execucoes/sync — recebe os treinos que estavam guardados no celular.
   * Cada treino é tratado SOZINHO: um com problema não impede os outros de entrar.
   */
  async sincronizar(usuarioId: string, dados: SincronizarExecucoes): Promise<ResultadoSync> {
    const aluno = await this.prisma.aluno.findUnique({ where: { usuarioId } });
    if (!aluno) throw new NotFoundException('Cadastro de aluno não encontrado');

    const resultados: Resultado[] = [];
    for (const execucao of dados.execucoes) {
      resultados.push(await this.salvarUma(aluno.id, execucao));
    }
    return { resultados };
  }

  private async salvarUma(alunoId: string, execucao: ExecucaoEntrada): Promise<Resultado> {
    const { clientId } = execucao;
    const rejeitar = (motivo: string): Resultado => ({ clientId, status: 'REJEITADA', motivo });
    const jaExistia: Resultado = { clientId, status: 'JA_EXISTIA', motivo: null };

    // 1) Já chegou antes? (o celular reenviou porque a resposta se perdeu no caminho)
    const existente = await this.prisma.execucaoTreino.findUnique({ where: { clientId } });
    if (existente) {
      return existente.alunoId === alunoId ? jaExistia : rejeitar('Código de treino já usado');
    }

    // 2) A versão da ficha é DESTE aluno? (pode ser uma versão antiga: tudo bem!)
    const versao = await this.prisma.fichaVersao.findFirst({
      where: { id: execucao.versaoId, ficha: { alunoId } },
      include: { itens: { select: { id: true } } },
    });
    if (!versao) return rejeitar('Ficha não encontrada');

    // 3) Cada série é de um exercício DAQUELA versão, sem série repetida
    const itensDaVersao = new Set(versao.itens.map((item) => item.id));
    if (execucao.series.some((serie) => !itensDaVersao.has(serie.itemId))) {
      return rejeitar('Exercício não pertence a esta ficha');
    }
    const series = new Set(execucao.series.map((s) => `${s.itemId}#${s.numero}`));
    if (series.size !== execucao.series.length) return rejeitar('Série repetida no treino');

    // 4) Não dá para ter treinado no futuro
    const feitoEm = new Date(execucao.feitoEm);
    if (feitoEm.getTime() > Date.now() + CINCO_MINUTOS) {
      return rejeitar('A data do treino está no futuro');
    }

    // 5) Salva o treino com as séries (tudo junto: ou entra inteiro, ou nada)
    try {
      await this.prisma.execucaoTreino.create({
        data: {
          clientId,
          alunoId,
          versaoId: versao.id,
          feitoEm,
          series: { create: execucao.series },
        },
      });
      return { clientId, status: 'SALVA', motivo: null };
    } catch (erro) {
      // Dois envios do MESMO treino ao mesmo tempo: os dois passaram pelo passo 1,
      // mas o banco (clientId @unique) só deixou um entrar. O outro é repetição.
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        return jaExistia;
      }
      throw erro;
    }
  }
}
