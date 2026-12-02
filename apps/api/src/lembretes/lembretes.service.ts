import { Injectable } from '@nestjs/common';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';

const UM_MINUTO = 60_000;

/** "19:00" no horário de Brasília */
const hora = (data: Date) =>
  data.toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  });

/** "2026-12-03" → "03/12" */
const diaMes = (data: string) => data.slice(8, 10) + '/' + data.slice(5, 7);

/**
 * 🔔 LEMBRETES por push, rodados pelos robôs (e pelo admin, na hora, se quiser):
 * - aula daqui a ~1h, para quem tem vaga confirmada
 * - mensalidade em aberto que vence hoje ou amanhã
 *
 * Cada lembrete sai UMA vez só: antes de enviar, o robô "carimba" lembreteEnviadoEm.
 * O carimbo só pega se o campo ainda estiver vazio, então mesmo com duas cópias
 * da API rodando o robô ao mesmo tempo, só uma consegue carimbar (e enviar).
 */
@Injectable()
export class LembretesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  /**
   * Aulas que começam entre 30 e 60 minutos a partir de agora.
   * O robô roda a cada 10 min; a janela de 30 min dá folga se uma rodada atrasar.
   */
  async lembrarAulas(agora = new Date()) {
    const reservas = await this.prisma.reserva.findMany({
      where: {
        status: 'CONFIRMADA',
        lembreteEnviadoEm: null,
        aula: {
          canceladaEm: null,
          inicio: {
            gte: new Date(agora.getTime() + 30 * UM_MINUTO),
            lte: new Date(agora.getTime() + 60 * UM_MINUTO),
          },
        },
      },
      include: { aluno: true, aula: { include: { modalidade: true, sala: true } } },
    });

    let enviados = 0;
    for (const reserva of reservas) {
      if (!(await this.carimbar('reserva', reserva.id, agora))) continue;
      await this.push.avisar(reserva.aluno.usuarioId, {
        titulo: `⏰ ${reserva.aula.modalidade.nome} às ${hora(reserva.aula.inicio)}`,
        corpo: `Sua aula começa em menos de 1 hora, na ${reserva.aula.sala.nome}. Não esqueça o QR de check-in!`,
        url: '/meu-qr',
        tag: `lembrete-aula-${reserva.aulaId}`,
      });
      enviados++;
    }
    return { enviados };
  }

  /** Mensalidades em aberto que vencem hoje ou amanhã (calendário de Brasília) */
  async lembrarMensalidades(agora = new Date()) {
    const hoje = hojeEmBrasilia(agora);
    const amanha = somarDias(hoje, 1);
    const mensalidades = await this.prisma.mensalidade.findMany({
      where: {
        status: 'ABERTA',
        lembreteEnviadoEm: null,
        vencimento: { gte: new Date(hoje), lte: new Date(amanha) },
      },
      include: { assinatura: { include: { aluno: true } } },
    });

    let enviados = 0;
    for (const mensalidade of mensalidades) {
      if (!(await this.carimbar('mensalidade', mensalidade.id, agora))) continue;
      const vencimento = mensalidade.vencimento.toISOString().slice(0, 10);
      const quando = vencimento === hoje ? 'vence HOJE' : `vence amanhã (${diaMes(vencimento)})`;
      await this.push.avisar(mensalidade.assinatura.aluno.usuarioId, {
        titulo: '💳 Mensalidade vencendo',
        corpo: `Sua mensalidade ${quando}. Pagando com PIX até o vencimento, você ganha 5% de desconto.`,
        url: '/plano',
        tag: `mensalidade-${mensalidade.id}`,
      });
      enviados++;
    }
    return { enviados };
  }

  /** Marca "lembrete enviado" SÓ se ainda não estava marcado. true = fui eu que marquei. */
  private async carimbar(tabela: 'reserva' | 'mensalidade', id: string, agora: Date) {
    const onde = { where: { id, lembreteEnviadoEm: null }, data: { lembreteEnviadoEm: agora } };
    const { count } =
      tabela === 'reserva'
        ? await this.prisma.reserva.updateMany(onde)
        : await this.prisma.mensalidade.updateMany(onde);
    return count === 1;
  }
}
