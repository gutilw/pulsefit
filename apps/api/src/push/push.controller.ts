import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import {
  cancelarInscricaoPushSchema,
  inscricaoPushSchema,
  type CancelarInscricaoPush,
  type InscricaoPushEntrada,
} from '@pulsefit/contracts';
import { UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { InscricoesPushService } from './inscricoes-push.service';

// Sem @Perfis: qualquer pessoa LOGADA pode receber notificações
@Controller('push')
export class PushController {
  constructor(private readonly inscricoes: InscricoesPushService) {}

  // GET /push/chave-publica → o navegador precisa dela para se inscrever
  @Get('chave-publica')
  chavePublica() {
    return this.inscricoes.chavePublica();
  }

  // POST /push/inscricoes → guarda o "endereço de entrega" deste aparelho
  @Post('inscricoes')
  @HttpCode(204)
  inscrever(
    @UsuarioAtual() usuario: DadosDoToken,
    @Body(new ZodValidationPipe(inscricaoPushSchema)) dados: InscricaoPushEntrada,
  ) {
    return this.inscricoes.inscrever(usuario.sub, dados);
  }

  // DELETE /push/inscricoes → para de receber neste aparelho
  @Delete('inscricoes')
  @HttpCode(204)
  cancelar(
    @UsuarioAtual() usuario: DadosDoToken,
    @Body(new ZodValidationPipe(cancelarInscricaoPushSchema)) dados: CancelarInscricaoPush,
  ) {
    return this.inscricoes.cancelar(usuario.sub, dados);
  }

  // POST /push/teste → manda uma notificação de teste para mim mesmo
  @Post('teste')
  @HttpCode(200)
  testar(@UsuarioAtual() usuario: DadosDoToken) {
    return this.inscricoes.testar(usuario.sub);
  }
}
