import { Body, Controller, Get, Post } from '@nestjs/common';
import { criarModalidadeSchema, type CriarModalidade } from '@pulsefit/contracts';
import { Perfis, Publico } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ModalidadesService } from './modalidades.service';

@Controller('modalidades')
export class ModalidadesController {
  constructor(private readonly modalidadesService: ModalidadesService) {}

  @Publico()
  @Get()
  listar() {
    return this.modalidadesService.listar();
  }

  @Perfis('ADMIN')
  @Post()
  criar(@Body(new ZodValidationPipe(criarModalidadeSchema)) dados: CriarModalidade) {
    return this.modalidadesService.criar(dados);
  }
}
