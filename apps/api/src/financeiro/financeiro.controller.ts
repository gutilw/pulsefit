import { Controller, HttpCode, Post } from '@nestjs/common';
import { Perfis } from '../auth/permissoes.decorators';
import { SuspensaoService } from './suspensao.service';

@Controller('financeiro')
export class FinanceiroController {
  constructor(private readonly suspensao: SuspensaoService) {}

  /** Roda a suspensão na hora (o robô já faz isso sozinho todo dia às 3h). */
  @Perfis('ADMIN')
  @Post('suspender-inadimplentes')
  @HttpCode(200)
  suspenderInadimplentes() {
    return this.suspensao.suspenderInadimplentes();
  }
}
