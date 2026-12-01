import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PresencaService } from '../presenca/presenca.service';
import { FILA_PRESENCA, JOB_MARCAR_FALTAS, JOB_SAIDA_AUTOMATICA } from './filas';

/** O "operário" da fila de presença */
@Processor(FILA_PRESENCA)
export class PresencaProcessor extends WorkerHost {
  private readonly logger = new Logger(PresencaProcessor.name);

  constructor(private readonly presenca: PresencaService) {
    super();
  }

  async process(job: Job) {
    switch (job.name) {
      case JOB_SAIDA_AUTOMATICA:
        return this.presenca.saidaAutomatica();
      case JOB_MARCAR_FALTAS:
        return this.presenca.marcarFaltas();
      default:
        this.logger.warn(`Trabalho desconhecido na fila ${FILA_PRESENCA}: ${job.name}`);
    }
  }
}
