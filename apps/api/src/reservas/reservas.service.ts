import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { inicioDaSemana, motivoParaNaoReservar, somarDias } from '@pulsefit/domain';
import { travarAula } from '../aulas/travar-aula';
import { PrismaService } from '../prisma/prisma.service';

/** O dia ("AAAA-MM-DD") de um horário, no calendário de Brasília */
const diaEmBrasilia = (data: Date) =>
  data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

@Injectable()
export class ReservasService {
  constructor(private readonly prisma: PrismaService) {}

  async reservar(usuarioId: string, aulaId: string) {
    // 1. A ficha do aluno logado
    const aluno = await this.prisma.aluno.findUnique({ where: { usuarioId } });
    if (!aluno) throw new NotFoundException('Cadastro de aluno não encontrado');

    // Tudo daqui para baixo acontece COM A CATRACA TRAVADA
    return this.prisma.$transaction(async (tx) => {
      // 2. 🔒 Passa na catraca: lê a aula e trava até o fim
      const aula = await travarAula(tx, aulaId);
      if (!aula) throw new NotFoundException('Aula não encontrada');

      // 3. Junta as informações para a SUA regra (tarefa 24)
      const assinatura = await tx.assinatura.findFirst({
        where: { alunoId: aluno.id, status: 'ATIVA' },
        include: { plano: true },
      });

      // Quantas reservas o aluno já tem na semana da aula (de segunda a domingo)
      const segunda = inicioDaSemana(diaEmBrasilia(aula.inicio));
      const reservasNaSemana = await tx.reserva.count({
        where: {
          alunoId: aluno.id,
          status: { in: ['CONFIRMADA', 'ESPERA', 'PRESENTE'] },
          aula: {
            inicio: {
              gte: new Date(`${segunda}T00:00:00-03:00`),
              lt: new Date(`${somarDias(segunda, 7)}T00:00:00-03:00`),
            },
          },
        },
      });

      // 4. A SUA regra decide se pode
      const motivo = motivoParaNaoReservar({
        agora: new Date(),
        inicioDaAula: aula.inicio,
        aulaCancelada: aula.canceladaEm !== null,
        assinaturaAtiva: assinatura !== null,
        bloqueadoAte: aluno.bloqueadoAte,
        limiteAulasSemana: assinatura?.plano.limiteAulasSemana ?? null,
        reservasNaSemana,
      });
      if (motivo) throw new ConflictException(motivo);

      // 5. Tem vaga? Confirma. Não tem? Vai para a fila.
      const temVaga = aula.vagasOcupadas < aula.vagas;
      const reserva = await tx.reserva.create({
        data: { aulaId: aula.id, alunoId: aluno.id, status: temVaga ? 'CONFIRMADA' : 'ESPERA' },
      });

      if (temVaga) {
        // Ocupou uma vaga: soma 1 nas vagas ocupadas
        await tx.aula.update({
          where: { id: aula.id },
          data: { vagasOcupadas: { increment: 1 } },
        });
        return { ...reserva, posicaoNaFila: null };
      }

      // Na fila: a posição é quantos estão esperando desde antes (incluindo ele)
      const posicaoNaFila = await tx.reserva.count({
        where: { aulaId: aula.id, status: 'ESPERA', criadoEm: { lte: reserva.criadoEm } },
      });
      return { ...reserva, posicaoNaFila };
    });
  }
}
