import { Module } from '@nestjs/common';
import { UnidadesController } from './unidades.controller';
import { UnidadesService } from './unidades.service';

@Module({
  controllers: [UnidadesController], // os balcões deste departamento
  providers: [UnidadesService], // os funcionários dos fundos
})
export class UnidadesModule {}
