import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { FinanceiroModule } from './financeiro/financeiro.module';
import { HealthController } from './health/health.controller';
import { JobsModule } from './jobs/jobs.module';
import { PrismaModule } from './prisma/prisma.module';
import { UnidadesModule } from './unidades/unidades.module';
import { PlanosModule } from './planos/planos.module';
import { AlunosModule } from './alunos/alunos.module';
import { AssinaturasModule } from './assinaturas/assinaturas.module';
import { MensalidadesModule } from './mensalidades/mensalidades.module';
/**
 * Módulo raiz: é aqui que cada "pedaço" da API (health, alunos, aulas...)
 * é registrado. Hoje ainda está vazio.
 */
@Module({
  imports: [
    PrismaModule,
    AuthModule,
    FinanceiroModule,
    UnidadesModule,
    PlanosModule,
    AlunosModule,
    AssinaturasModule,
    AssinaturasModule,
    MensalidadesModule,
    JobsModule.register(),
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
