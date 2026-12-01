import { Global, Module } from '@nestjs/common';
import { LotacaoController } from './lotacao.controller';
import { LotacaoService } from './lotacao.service';

// @Global: o check-in (e os robôs) avisam a lotação de qualquer lugar da API
@Global()
@Module({
  controllers: [LotacaoController],
  providers: [LotacaoService],
  exports: [LotacaoService],
})
export class LotacaoModule {}
