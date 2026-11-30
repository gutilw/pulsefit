import { Body, Controller, Get, Post } from '@nestjs/common';
import { criarUnidadeSchema, type CriarUnidade } from '@pulsefit/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UnidadesService } from './unidades.service';
import { Perfis, Publico } from '../auth/permissoes.decorators';

@Controller('unidades')
export class UnidadesController {
  // O balcão "chama" o funcionário dos fundos quando precisa
  constructor(private readonly unidadesService: UnidadesService) {}

  // Quem CONSULTA a lista
  @Publico()
  @Get()
  listar() {
    return this.unidadesService.listar();
  }

  // Quem ENVIA uma unidade nova para cadastrar
  @Perfis('ADMIN')
  @Post()
  criar(@Body(new ZodValidationPipe(criarUnidadeSchema)) dados: CriarUnidade) {
    return this.unidadesService.criar(dados);
  }
}
