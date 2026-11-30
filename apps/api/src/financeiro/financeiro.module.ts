import { Global, Module } from '@nestjs/common';
import { ConfigValoresService } from './config-valores.service';

// @Global: o ConfigValoresService fica disponível em qualquer departamento da API
@Global()
@Module({
  providers: [ConfigValoresService],
  exports: [ConfigValoresService],
})
export class FinanceiroModule {}
