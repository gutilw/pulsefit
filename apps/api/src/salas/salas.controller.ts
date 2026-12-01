import { Body, Controller, Get, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { criarSalaSchema, type CriarSala } from '@pulsefit/contracts';
import { Perfis, Publico } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SalasService } from './salas.service';

@Controller('salas')
export class SalasController {
  constructor(private readonly salasService: SalasService) {}

  // GET /salas            → todas
  // GET /salas?unidadeId= → só as de uma unidade
  @Publico()
  @Get()
  listar(@Query('unidadeId', new ParseUUIDPipe({ optional: true })) unidadeId?: string) {
    return this.salasService.listar(unidadeId);
  }

  @Perfis('ADMIN')
  @Post()
  criar(@Body(new ZodValidationPipe(criarSalaSchema)) dados: CriarSala) {
    return this.salasService.criar(dados);
  }
}
