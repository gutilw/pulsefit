import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { UnidadesModule } from './unidades/unidades.module';
/**
 * Módulo raiz: é aqui que cada "pedaço" da API (health, alunos, aulas...)
 * é registrado. Hoje ainda está vazio.
 */
@Module({
  imports: [PrismaModule, UnidadesModule],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
