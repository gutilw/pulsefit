import { Controller, Get, Query } from '@nestjs/common';
import {
  periodoQuerySchema,
  picosQuerySchema,
  type PeriodoQuery,
  type PicosQuery,
} from '@pulsefit/contracts';
import { Perfis } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RelatoriosService } from './relatorios.service';

@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly relatorios: RelatoriosService) {}

  // GET /relatorios/picos?unidadeId=...&semanas=8 → mapa de calor dia × hora
  @Perfis('ADMIN')
  @Get('picos')
  picos(@Query(new ZodValidationPipe(picosQuerySchema)) filtro: PicosQuery) {
    return this.relatorios.picos(filtro);
  }

  // GET /relatorios/modalidades?dias=30 → da mais procurada para a menos
  @Perfis('ADMIN')
  @Get('modalidades')
  modalidades(@Query(new ZodValidationPipe(periodoQuerySchema)) filtro: PeriodoQuery) {
    return this.relatorios.modalidades(filtro);
  }

  // GET /relatorios/ocupacao?dias=30 → ocupação média por modalidade e por instrutor
  @Perfis('ADMIN')
  @Get('ocupacao')
  ocupacao(@Query(new ZodValidationPipe(periodoQuerySchema)) filtro: PeriodoQuery) {
    return this.relatorios.ocupacao(filtro);
  }

  // GET /relatorios/inadimplencia → valor em aberto e % de alunos suspensos
  @Perfis('ADMIN')
  @Get('inadimplencia')
  inadimplencia() {
    return this.relatorios.inadimplencia();
  }
}
