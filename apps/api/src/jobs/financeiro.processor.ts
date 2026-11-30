import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { SuspensaoService } from '../financeiro/suspensao.service';
import { FILA_FINANCEIRO, JOB_SUSPENDER_INADIMPLENTES } from './filas';

/**
 * O "OPERÁRIO" da fila do financeiro: pega cada trabalho que chega e executa.
 * Se der erro, o BullMQ tenta de novo (ver attempts no agendador).
 */
@Processor(FILA_FINANCEIRO)
export class FinanceiroProcessor extends WorkerHost {
  private readonly logger = new Logger(FinanceiroProcessor.name);

  constructor(private readonly suspensao: SuspensaoService) {
    super();
  }

  async process(job: Job) {
    switch (job.name) {
      case JOB_SUSPENDER_INADIMPLENTES:
        return this.suspensao.suspenderInadimplentes();
      default:
        this.logger.warn(`Trabalho desconhecido na fila ${FILA_FINANCEIRO}: ${job.name}`);
    }
  }
}
