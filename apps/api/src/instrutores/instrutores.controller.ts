import { Body, Controller, Get, Post } from '@nestjs/common';
import { criarInstrutorSchema, type CriarInstrutor } from '@pulsefit/contracts';
import { Perfis } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { InstrutoresService } from './instrutores.service';

@Controller('instrutores')
export class InstrutoresController {
  constructor(private readonly instrutoresService: InstrutoresService) {}

  @Perfis('ADMIN', 'RECEPCAO')
  @Get()
  listar() {
    return this.instrutoresService.listar();
  }

  @Perfis('ADMIN')
  @Post()
  criar(@Body(new ZodValidationPipe(criarInstrutorSchema)) dados: CriarInstrutor) {
    return this.instrutoresService.criar(dados);
  }
}
