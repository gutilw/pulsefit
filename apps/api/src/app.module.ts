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
import { ModalidadesModule } from './modalidades/modalidades.module';
import { SalasModule } from './salas/salas.module';
import { InstrutoresModule } from './instrutores/instrutores.module';
import { AulasModule } from './aulas/aulas.module';
import { ReservasModule } from './reservas/reservas.module';
import { LotacaoModule } from './lotacao/lotacao.module';
import { PresencaModule } from './presenca/presenca.module';
import { QrModule } from './qr/qr.module';
import { CheckinsModule } from './checkins/checkins.module';
import { ExerciciosModule } from './exercicios/exercicios.controller';
import { FichasModule } from './fichas/fichas.module';
import { ExecucoesModule } from './execucoes/execucoes.module';
import { PushModule } from './push/push.module';
import { LembretesModule } from './lembretes/lembretes.module';
import { RelatoriosModule } from './relatorios/relatorios.module';
import { TurmasModule } from './turmas/turmas.module';
/**
 * Módulo raiz: é aqui que cada "pedaço" da API (health, alunos, aulas...)
 * é registrado.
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
    MensalidadesModule,
    ModalidadesModule,
    SalasModule,
    InstrutoresModule,
    AulasModule,
    ReservasModule,
    LotacaoModule,
    PresencaModule,
    QrModule,
    CheckinsModule,
    ExerciciosModule,
    FichasModule,
    ExecucoesModule,
    PushModule,
    LembretesModule,
    RelatoriosModule,
    TurmasModule,
    JobsModule.register(),
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
