import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { sincronizarExecucoesSchema, type SincronizarExecucoes } from '@pulsefit/contracts';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ExecucoesService } from './execucoes.service';

@Controller('execucoes')
export class ExecucoesController {
  constructor(private readonly execucoesService: ExecucoesService) {}

  // POST /execucoes/sync → o celular manda os treinos que estavam guardados
  // 200 (e não 201): a resposta diz, treino por treino, o que aconteceu
  @Perfis('ALUNO')
  @Post('sync')
  @HttpCode(200)
  sincronizar(
    @UsuarioAtual() usuario: DadosDoToken,
    @Body(new ZodValidationPipe(sincronizarExecucoesSchema)) dados: SincronizarExecucoes,
  ) {
    return this.execucoesService.sincronizar(usuario.sub, dados);
  }
}
