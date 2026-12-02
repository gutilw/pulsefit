import { Controller, Global, HttpCode, Module, Post } from '@nestjs/common';
import { Perfis } from '../auth/permissoes.decorators';
import { LembretesService } from './lembretes.service';

// Para o admin rodar os lembretes na hora (eles já rodam sozinhos pelos robôs)
@Controller('lembretes')
export class LembretesController {
  constructor(private readonly lembretes: LembretesService) {}

  @Perfis('ADMIN')
  @Post('aulas')
  @HttpCode(200)
  aulas() {
    return this.lembretes.lembrarAulas();
  }

  @Perfis('ADMIN')
  @Post('mensalidades')
  @HttpCode(200)
  mensalidades() {
    return this.lembretes.lembrarMensalidades();
  }
}

// @Global: os robôs (JobsModule) usam o LembretesService
@Global()
@Module({
  controllers: [LembretesController],
  providers: [LembretesService],
  exports: [LembretesService],
})
export class LembretesModule {}
