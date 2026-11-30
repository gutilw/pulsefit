import { Body, Controller, Get, Post } from '@nestjs/common';
import { criarPlanoSchema, type CriarPlano } from '@pulsefit/contracts';
import { Perfis, Publico } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PlanosService } from './planos.service';

@Controller('planos')
export class PlanosController {
  constructor(private readonly planosService: PlanosService) {}

  // Qualquer pessoa pode ver os planos (é a "vitrine" da academia)
  @Publico()
  @Get()
  listar() {
    return this.planosService.listar();
  }

  // Só o administrador cadastra planos
  @Perfis('ADMIN')
  @Post()
  criar(@Body(new ZodValidationPipe(criarPlanoSchema)) dados: CriarPlano) {
    return this.planosService.criar(dados);
  }
}
