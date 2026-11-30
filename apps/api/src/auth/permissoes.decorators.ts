import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Perfil } from '@pulsefit/contracts';
import type { DadosDoToken } from './token.service';

export const CHAVE_PUBLICO = 'publico';
export const CHAVE_PERFIS = 'perfis';

/**
 * Placa "ENTRADA LIVRE": qualquer pessoa pode usar, mesmo sem login.
 * Ex.: @Publico() em cima de um @Get()
 */
export const Publico = () => SetMetadata(CHAVE_PUBLICO, true);

/**
 * Placa "SÓ PARA...": só quem tem um desses perfis pode usar.
 * Ex.: @Perfis('ADMIN')  ou  @Perfis('ADMIN', 'RECEPCAO')
 */
export const Perfis = (...perfis: Perfil[]) => SetMetadata(CHAVE_PERFIS, perfis);

/**
 * Pega os dados de quem está logado (o que está escrito na pulseira).
 * Ex.: minhaRota(@UsuarioAtual() usuario: DadosDoToken)
 */
export const UsuarioAtual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): DadosDoToken => ctx.switchToHttp().getRequest().usuario,
);
