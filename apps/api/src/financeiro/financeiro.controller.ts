import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { novoValorSchema, type NovoValor } from '@pulsefit/contracts';
import { Perfis } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ConfigValoresService } from './config-valores.service';
import { SuspensaoService } from './suspensao.service';

@Controller('financeiro')
export class FinanceiroController {
  constructor(
    private readonly suspensao: SuspensaoService,
    private readonly valores: ConfigValoresService,
  ) {}

  /** GET /financeiro/valores → o histórico da taxa de matrícula (e o que vale hoje) */
  @Perfis('ADMIN')
  @Get('valores')
  historico() {
    return this.valores.historico();
  }

  /** POST /financeiro/valores → agenda um reajuste (de hoje em diante) */
  @Perfis('ADMIN')
  @Post('valores')
  reajustar(@Body(new ZodValidationPipe(novoValorSchema)) dados: NovoValor) {
    return this.valores.reajustar(dados);
  }

  /** Roda a suspensão na hora (o robô já faz isso sozinho todo dia às 3h). */
  @Perfis('ADMIN')
  @Post('suspender-inadimplentes')
  @HttpCode(200)
  suspenderInadimplentes() {
    return this.suspensao.suspenderInadimplentes();
  }
}
