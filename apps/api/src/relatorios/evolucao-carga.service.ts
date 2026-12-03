import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { EvolucaoCarga, Exercicio, PontoDeCarga } from '@pulsefit/contracts';
import type { DadosDoToken } from '../auth/token.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * 📈 EVOLUÇÃO DE CARGA: como a carga do aluno num exercício foi mudando, treino a treino.
 * Junta TODAS as versões da ficha: o supino da versão 1 e o da versão 2 são o mesmo
 * exercício, então aparecem no mesmo gráfico.
 */
@Injectable()
export class EvolucaoCargaService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * De quem é o gráfico?
   * - ALUNO: sempre o DELE (o alunoId da URL é ignorado: ninguém espia o treino dos outros)
   * - INSTRUTOR e ADMIN: o aluno que pedirem (obrigatório)
   */
  private async alunoDoGrafico(usuario: DadosDoToken, alunoId?: string): Promise<string> {
    if (usuario.perfil === 'ALUNO') {
      const aluno = await this.prisma.aluno.findUnique({ where: { usuarioId: usuario.sub } });
      if (!aluno) throw new NotFoundException('Cadastro de aluno não encontrado');
      return aluno.id;
    }
    if (!alunoId) throw new BadRequestException('Informe o aluno (alunoId)');
    return alunoId;
  }

  /**
   * Um ponto por DIA de treino: a maior carga usada naquele exercício naquele dia.
   * DISTINCT ON (dia) + ORDER BY dia, carga DESC: de cada dia, fica só a PRIMEIRA linha,
   * que é a de maior carga (no empate, a de mais repetições).
   */
  async evolucao(
    usuario: DadosDoToken,
    exercicioId: string,
    alunoId?: string,
  ): Promise<EvolucaoCarga> {
    const alvo = await this.alunoDoGrafico(usuario, alunoId);
    const exercicio = await this.prisma.exercicio.findUnique({
      where: { id: exercicioId },
      select: { id: true, nome: true, grupoMuscular: true },
    });
    if (!exercicio) throw new NotFoundException('Exercício não encontrado');

    const pontos = await this.prisma.$queryRaw<PontoDeCarga[]>`
      SELECT DISTINCT ON (dia)
        to_char(dia, 'YYYY-MM-DD') AS "dia",
        "cargaKg" AS "cargaMaximaKg",
        "repeticoes"
      FROM (
        SELECT (e."feitoEm" AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
               s."cargaKg", s."repeticoes"
        FROM "SerieExecutada" s
        JOIN "ExecucaoTreino" e ON e."id" = s."execucaoId"
        JOIN "ItemFicha" i ON i."id" = s."itemId"
        WHERE e."alunoId" = ${alvo}::uuid
          AND i."exercicioId" = ${exercicioId}::uuid
      ) AS series
      ORDER BY dia, "cargaKg" DESC, "repeticoes" DESC
    `;
    return { exercicio, pontos };
  }

  /** Os exercícios em que o aluno já registrou alguma série (para escolher o gráfico) */
  async exerciciosFeitos(usuario: DadosDoToken, alunoId?: string): Promise<Exercicio[]> {
    const alvo = await this.alunoDoGrafico(usuario, alunoId);
    return this.prisma.exercicio.findMany({
      where: { itens: { some: { seriesFeitas: { some: { execucao: { alunoId: alvo } } } } } },
      select: { id: true, nome: true, grupoMuscular: true },
      orderBy: { nome: 'asc' },
    });
  }
}
