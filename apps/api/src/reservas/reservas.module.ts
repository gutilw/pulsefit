import { Module } from '@nestjs/common';
import { ReservasDoAlunoController } from './reservas-do-aluno.controller';
import { ReservasController } from './reservas.controller';
import { ReservasService } from './reservas.service';

@Module({
  controllers: [ReservasController, ReservasDoAlunoController],
  providers: [ReservasService],
})
export class ReservasModule {}
