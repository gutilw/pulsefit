import { Body, Controller, Get, Post } from '@nestjs/common';
import { contratarPlanoSchema, type ContratarPlano } from '@pulsefit/contracts';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AssinaturasService } from './assinaturas.service';

@Controller('assinaturas')
export class AssinaturasController {
  constructor(private readonly assinaturasService: AssinaturasService) {}

  // A assinatura do aluno logado, com as mensalidades (ou null, se ele não tiver)
  @Perfis('ALUNO')
  @Get('minha')
  minha(@UsuarioAtual() usuario: DadosDoToken) {
    return this.assinaturasService.minha(usuario.sub);
  }

  // Só o próprio aluno contrata o plano dele
  @Perfis('ALUNO')
  @Post()
  contratar(
    @UsuarioAtual() usuario: DadosDoToken,
    @Body(new ZodValidationPipe(contratarPlanoSchema)) dados: ContratarPlano,
  ) {
    return this.assinaturasService.contratar(usuario.sub, dados);
  }
}
