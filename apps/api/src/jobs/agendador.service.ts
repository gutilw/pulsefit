import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  FILA_FINANCEIRO,
  FILA_LEMBRETES,
  FILA_PRESENCA,
  JOB_LEMBRAR_AULAS,
  JOB_LEMBRAR_MENSALIDADES,
  JOB_MARCAR_FALTAS,
  JOB_SAIDA_AUTOMATICA,
  JOB_SUSPENDER_INADIMPLENTES,
} from './filas';

const TENTATIVAS = { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } } as const;

/**
 * O "DESPERTADOR": ao ligar a API, registra (ou atualiza) os horários dos robôs no Redis.
 * Usar o Redis em vez de um timer na memória garante que, mesmo com várias cópias
 * da API rodando, o trabalho roda UMA vez só por horário.
 */
@Injectable()
export class AgendadorService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AgendadorService.name);

  constructor(
    @InjectQueue(FILA_FINANCEIRO) private readonly filaFinanceiro: Queue,
    @InjectQueue(FILA_PRESENCA) private readonly filaPresenca: Queue,
    @InjectQueue(FILA_LEMBRETES) private readonly filaLembretes: Queue,
  ) {}

  async onApplicationBootstrap() {
    await this.filaFinanceiro.upsertJobScheduler(
      'suspensao-diaria',
      { pattern: '0 3 * * *', tz: 'America/Sao_Paulo' }, // todo dia às 3h (horário de Brasília)
      { name: JOB_SUSPENDER_INADIMPLENTES, opts: TENTATIVAS },
    );
    await this.filaPresenca.upsertJobScheduler(
      'saida-automatica',
      { every: 10 * 60_000 }, // a cada 10 minutos
      { name: JOB_SAIDA_AUTOMATICA, opts: TENTATIVAS },
    );
    await this.filaPresenca.upsertJobScheduler(
      'marcar-faltas',
      { every: 15 * 60_000 }, // a cada 15 minutos
      { name: JOB_MARCAR_FALTAS, opts: TENTATIVAS },
    );
    await this.filaLembretes.upsertJobScheduler(
      'lembrar-aulas',
      { every: 10 * 60_000 }, // a cada 10 minutos (aulas que começam em 30–60 min)
      { name: JOB_LEMBRAR_AULAS, opts: TENTATIVAS },
    );
    await this.filaLembretes.upsertJobScheduler(
      'lembrar-mensalidades',
      { pattern: '0 9 * * *', tz: 'America/Sao_Paulo' }, // todo dia às 9h (não acorda ninguém)
      { name: JOB_LEMBRAR_MENSALIDADES, opts: TENTATIVAS },
    );
    this.logger.log(
      'Robôs agendados: suspensão (3h), saída automática (10 min), faltas (15 min), ' +
        'lembrete de aula (10 min), lembrete de mensalidade (9h)',
    );
  }
}
