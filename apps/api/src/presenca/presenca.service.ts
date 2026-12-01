import { Injectable, Logger } from '@nestjs/common';
import { bloqueioPorFaltas, DIAS_DA_JANELA_DE_FALTAS } from '@pulsefit/domain';
import { LotacaoService } from '../lotacao/lotacao.service';
import { PrismaService } from '../prisma/prisma.service';

/** Depois de quanto tempo sem avisar a saída o aluno "sai sozinho" (regra do desafio) */
export const HORAS_ATE_SAIDA_AUTOMATICA = 3;
const UM_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Os robôs de PRESENÇA (rodam sozinhos de tempos em tempos — ver JobsModule):
 *
 * - saidaAutomatica: quem fez check-in há mais de 3h e não saiu ganha a saída automática
 *   (entrada + 3h), para a lotação não ficar "presa".
 * - marcarFaltas: reserva CONFIRMADA de aula que já terminou (ou seja, sem check-in,
 *   porque o check-in teria virado PRESENTE) vira FALTA; e 3 faltas em 30 dias bloqueiam.
 */
@Injectable()
export class PresencaService {
  private readonly logger = new Logger(PresencaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lotacao: LotacaoService,
  ) {}

  async saidaAutomatica(agora: Date = new Date()): Promise<{ saidas: number }> {
    const limite = new Date(agora.getTime() - HORAS_ATE_SAIDA_AUTOMATICA * 60 * 60 * 1000);

    // A saída fica registrada como entrada + 3h (e não "agora"), que é mais perto da verdade
    const alterados = await this.prisma.$queryRaw<{ unidadeId: string }[]>`
      UPDATE "Checkin"
      SET "saida" = "entrada" + make_interval(hours => ${HORAS_ATE_SAIDA_AUTOMATICA}),
          "saidaAutomatica" = true
      WHERE "saida" IS NULL AND "entrada" < ${limite}
      RETURNING "unidadeId"
    `;

    for (const unidadeId of new Set(alterados.map((a) => a.unidadeId))) {
      await this.lotacao.avisarMudanca(unidadeId);
    }
    if (alterados.length > 0) this.logger.log(`Saída automática: ${alterados.length} check-in(s)`);
    return { saidas: alterados.length };
  }

  async marcarFaltas(agora: Date = new Date()): Promise<{ faltas: number; bloqueados: number }> {
    const semPresenca = await this.prisma.reserva.findMany({
      where: { status: 'CONFIRMADA', aula: { fim: { lt: agora } } },
      select: { id: true, alunoId: true },
    });
    if (semPresenca.length === 0) return { faltas: 0, bloqueados: 0 };

    await this.prisma.reserva.updateMany({
      where: { id: { in: semPresenca.map((r) => r.id) }, status: 'CONFIRMADA' },
      data: { status: 'FALTA' },
    });

    // Para cada aluno que levou falta agora: chegou a 3 em 30 dias? Bloqueia (regra da tarefa 26)
    let bloqueados = 0;
    const desde = new Date(agora.getTime() - DIAS_DA_JANELA_DE_FALTAS * UM_DIA_MS);
    for (const alunoId of new Set(semPresenca.map((r) => r.alunoId))) {
      const faltas = await this.prisma.reserva.count({
        where: { alunoId, status: 'FALTA', aula: { inicio: { gte: desde } } },
      });
      const bloqueadoAte = bloqueioPorFaltas(faltas, agora);
      if (bloqueadoAte) {
        // Não encurta um bloqueio que já vai mais longe
        const { count } = await this.prisma.aluno.updateMany({
          where: {
            id: alunoId,
            OR: [{ bloqueadoAte: null }, { bloqueadoAte: { lt: bloqueadoAte } }],
          },
          data: { bloqueadoAte },
        });
        bloqueados += count;
      }
    }

    this.logger.log(`Faltas marcadas: ${semPresenca.length} (bloqueados: ${bloqueados})`);
    return { faltas: semPresenca.length, bloqueados };
  }
}
