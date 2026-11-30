import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { FILA_FINANCEIRO, JOB_SUSPENDER_INADIMPLENTES } from './filas';

/**
 * O "DESPERTADOR": ao ligar a API, registra (ou atualiza) os horários dos robôs no Redis.
 * Usar o Redis em vez de um timer na memória garante que, mesmo com várias cópias
 * da API rodando, o trabalho roda UMA vez só por horário.
 */
@Injectable()
export class AgendadorService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AgendadorService.name);

  constructor(@InjectQueue(FILA_FINANCEIRO) private readonly filaFinanceiro: Queue) {}

  async onApplicationBootstrap() {
    await this.filaFinanceiro.upsertJobScheduler(
      'suspensao-diaria',
      { pattern: '0 3 * * *', tz: 'America/Sao_Paulo' }, // todo dia às 3h (horário de Brasília)
      {
        name: JOB_SUSPENDER_INADIMPLENTES,
        opts: { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
      },
    );
    this.logger.log('Robô de suspensão agendado: todo dia às 3h (America/Sao_Paulo)');
  }
}
