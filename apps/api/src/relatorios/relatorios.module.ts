import { Module } from '@nestjs/common';
import { EvolucaoCargaService } from './evolucao-carga.service';
import { RelatoriosController } from './relatorios.controller';
import { RelatoriosService } from './relatorios.service';

@Module({
  controllers: [RelatoriosController],
  providers: [RelatoriosService, EvolucaoCargaService],
})
export class RelatoriosModule {}
