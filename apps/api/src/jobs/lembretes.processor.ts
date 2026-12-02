import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { LembretesService } from '../lembretes/lembretes.service';
import { FILA_LEMBRETES, JOB_LEMBRAR_AULAS, JOB_LEMBRAR_MENSALIDADES } from './filas';

/** O "operário" da fila de lembretes (push) */
@Processor(FILA_LEMBRETES)
export class LembretesProcessor extends WorkerHost {
  private readonly logger = new Logger(LembretesProcessor.name);

  constructor(private readonly lembretes: LembretesService) {
    super();
  }

  async process(job: Job) {
    switch (job.name) {
      case JOB_LEMBRAR_AULAS:
        return this.lembretes.lembrarAulas();
      case JOB_LEMBRAR_MENSALIDADES:
        return this.lembretes.lembrarMensalidades();
      default:
        this.logger.warn(`Trabalho desconhecido na fila ${FILA_LEMBRETES}: ${job.name}`);
    }
  }
}
