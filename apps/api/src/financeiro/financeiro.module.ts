import { Global, Module } from '@nestjs/common';
import { ConfigValoresService } from './config-valores.service';
import { FinanceiroController } from './financeiro.controller';
import { SuspensaoService } from './suspensao.service';

// @Global: os serviços do financeiro ficam disponíveis em qualquer departamento da API
@Global()
@Module({
  controllers: [FinanceiroController],
  providers: [ConfigValoresService, SuspensaoService],
  exports: [ConfigValoresService, SuspensaoService],
})
export class FinanceiroModule {}
