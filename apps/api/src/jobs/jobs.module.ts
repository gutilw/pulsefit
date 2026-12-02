import { BullModule } from '@nestjs/bullmq';
import { type DynamicModule, Module } from '@nestjs/common';
import { AgendadorService } from './agendador.service';
import { FILA_FINANCEIRO, FILA_LEMBRETES, FILA_PRESENCA } from './filas';
import { FinanceiroProcessor } from './financeiro.processor';
import { LembretesProcessor } from './lembretes.processor';
import { PresencaProcessor } from './presenca.processor';

/**
 * Robôs (trabalhos agendados) com BullMQ + Redis.
 * Nos testes ficam DESLIGADOS (DESATIVAR_JOBS=1): lá a gente chama os serviços direto.
 */
@Module({})
export class JobsModule {
  static register(): DynamicModule {
    if (process.env.DESATIVAR_JOBS === '1') return { module: JobsModule };

    const redis = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
    return {
      module: JobsModule,
      imports: [
        BullModule.forRoot({
          connection: { host: redis.hostname, port: Number(redis.port || 6379) },
        }),
        BullModule.registerQueue(
          { name: FILA_FINANCEIRO },
          { name: FILA_PRESENCA },
          { name: FILA_LEMBRETES },
        ),
      ],
      providers: [FinanceiroProcessor, PresencaProcessor, LembretesProcessor, AgendadorService],
    };
  }
}
