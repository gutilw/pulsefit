import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  bloqueioPorFaltas,
  DIAS_DA_JANELA_DE_FALTAS,
  inicioDaSemana,
  motivoParaNaoReservar,
  somarDias,
  statusAoCancelar,
} from '@pulsefit/domain';
import { travarAula } from '../aulas/travar-aula';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';

/** O dia ("AAAA-MM-DD") de um horário, no calendário de Brasília */
const diaEmBrasilia = (data: Date) =>
  data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

const UM_DIA_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ReservasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}
  async reservar(usuarioId: string, aulaId: string) {
    // 1. A ficha do aluno logado
    const aluno = await this.prisma.aluno.findUnique({ where: { usuarioId } });
    if (!aluno) throw new NotFoundException('Cadastro de aluno não encontrado');

    // Tudo daqui para baixo acontece COM A CATRACA TRAVADA
    return this.prisma.$transaction(async (tx) => {
      // 2. 🔒 Passa na catraca: lê a aula e trava até o fim
      const aula = await travarAula(tx, aulaId);
      if (!aula) throw new NotFoundException('Aula não encontrada');

      // 3. Junta as informações para a regra da reserva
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

      // 4. A regra decide se pode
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
        await tx.aula.update({
          where: { id: aula.id },
          data: { vagasOcupadas: { increment: 1 } },
        });
        return { ...reserva, posicaoNaFila: null };
      }

      const posicaoNaFila = await tx.reserva.count({
        where: { aulaId: aula.id, status: 'ESPERA', criadoEm: { lte: reserva.criadoEm } },
      });
      return { ...reserva, posicaoNaFila };
    });
  }

  /**
   * As reservas ATIVAS (confirmadas ou na fila) do aluno logado, de aulas que ainda
   * não terminaram, da mais próxima para a mais distante. Quem está na fila ganha a posição.
   */
  async minhas(usuarioId: string) {
    const reservas = await this.prisma.reserva.findMany({
      where: {
        aluno: { usuarioId },
        status: { in: ['CONFIRMADA', 'ESPERA'] },
        aula: { fim: { gt: new Date() } },
      },
      orderBy: { aula: { inicio: 'asc' } },
      include: {
        aula: {
          select: {
            id: true,
            inicio: true,
            fim: true,
            modalidade: { select: { nome: true } },
            instrutor: { select: { nome: true } },
            sala: { select: { nome: true } },
          },
        },
      },
    });

    return Promise.all(
      reservas.map(async (reserva) => ({
        ...reserva,
        posicaoNaFila:
          reserva.status === 'ESPERA'
            ? await this.prisma.reserva.count({
                where: {
                  aulaId: reserva.aulaId,
                  status: 'ESPERA',
                  criadoEm: { lte: reserva.criadoEm },
                },
              })
            : null,
      })),
    );
  }

  async cancelar(usuarioId: string, reservaId: string) {
    // 1. A reserva precisa ser DESTE aluno (se for de outro: "não encontrada")
    const encontrada = await this.prisma.reserva.findFirst({
      where: { id: reservaId, aluno: { usuarioId } },
    });
    if (!encontrada) throw new NotFoundException('Reserva não encontrada');

    const resultado = await this.prisma.$transaction(async (tx) => {
      // 2. 🔒 Catraca da aula: ninguém mexe nas vagas dela enquanto cancelamos
      const aula = (await travarAula(tx, encontrada.aulaId))!;
      const agora = new Date();
      if (aula.inicio <= agora) throw new ConflictException('A aula já começou');

      // 3. Relê a reserva JÁ com a catraca travada (alguém pode ter mexido antes)
      const reserva = await tx.reserva.findUniqueOrThrow({ where: { id: reservaId } });
      if (reserva.status !== 'CONFIRMADA' && reserva.status !== 'ESPERA') {
        throw new ConflictException('Esta reserva não está ativa');
      }

      // 4. Sair da fila é sempre sem penalidade; quem tinha vaga segue a regra das 2h
      const novoStatus =
        reserva.status === 'ESPERA' ? 'CANCELADA' : statusAoCancelar(aula.inicio, agora);
      const cancelada = await tx.reserva.update({
        where: { id: reserva.id },
        data: { status: novoStatus, canceladaEm: agora },
      });

      // 5. Quem tinha vaga saiu: o 1º da fila ganha a vaga. Sem fila, a vaga fica livre.
      let promovida: { id: string; alunoId: string } | null = null;
      if (reserva.status === 'CONFIRMADA') {
        const primeiroDaFila = await tx.reserva.findFirst({
          where: { aulaId: aula.id, status: 'ESPERA' },
          orderBy: { criadoEm: 'asc' },
        });
        if (primeiroDaFila) {
          await tx.reserva.update({
            where: { id: primeiroDaFila.id },
            data: { status: 'CONFIRMADA' },
          });
          promovida = { id: primeiroDaFila.id, alunoId: primeiroDaFila.alunoId };
        } else {
          await tx.aula.update({
            where: { id: aula.id },
            data: { vagasOcupadas: { decrement: 1 } },
          });
        }
      }

      // 6. Virou falta? Conta as faltas dos últimos 30 dias e, se chegou a 3, bloqueia
      let bloqueadoAte: Date | null = null;
      if (novoStatus === 'FALTA') {
        const faltas = await tx.reserva.count({
          where: {
            alunoId: reserva.alunoId,
            status: 'FALTA',
            aula: {
              inicio: { gte: new Date(agora.getTime() - DIAS_DA_JANELA_DE_FALTAS * UM_DIA_MS) },
            },
          },
        });
        bloqueadoAte = bloqueioPorFaltas(faltas, agora);
        if (bloqueadoAte) {
          await tx.aluno.update({ where: { id: reserva.alunoId }, data: { bloqueadoAte } });
        }
      }

      return { reserva: cancelada, promovida, bloqueadoAte };
    });

    // 7. Só DEPOIS de tudo gravado (fora da transação): avisa quem ganhou a vaga.
    //    Fora, porque push depende da internet e é lento: não pode segurar a catraca da aula.
    if (resultado.promovida) await this.avisarPromocao(resultado.promovida.id);
    return resultado;
  }

  /** 🔔 "Saiu sua vaga!" para quem estava em 1º na fila */
  private async avisarPromocao(reservaId: string) {
    const reserva = await this.prisma.reserva.findUniqueOrThrow({
      where: { id: reservaId },
      include: { aluno: true, aula: { include: { modalidade: true } } },
    });
    // Ex.: "qui., 03/12, 19:00" (sempre no horário de Brasília)
    const quando = reserva.aula.inicio.toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    await this.push.avisar(reserva.aluno.usuarioId, {
      titulo: '🎉 Saiu sua vaga!',
      corpo: `Você saiu da lista de espera de ${reserva.aula.modalidade.nome} (${quando}). Sua vaga está confirmada.`,
      url: '/reservas',
      tag: `vaga-${reserva.aulaId}`,
    });
  }
}
