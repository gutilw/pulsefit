import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Perfil } from '@pulsefit/contracts';
import { CHAVE_PERFIS, CHAVE_PUBLICO } from './permissoes.decorators';
import { TokenService } from './token.service';

/**
 * O "SEGURANÇA DA PORTA". Roda antes de TODA rota da API:
 *
 * 1. A rota tem a placa @Publico()?          → deixa passar.
 * 2. Não trouxe pulseira, ou ela é falsa/vencida? → 401 (quem é você?)
 * 3. A rota tem a placa @Perfis(...) e o perfil da pulseira não está na lista? → 403 (você não pode)
 * 4. Tudo certo → deixa passar e anota quem é (request.usuario).
 *
 * Por padrão, TUDO exige login. Esquecer a placa deixa a rota fechada, nunca aberta.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const alvos = [ctx.getHandler(), ctx.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos)) return true;

    const request = ctx.switchToHttp().getRequest();
    const [tipo, token] = String(request.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException('Faça login para continuar');
    }

    try {
      request.usuario = await this.tokens.verificarAccessToken(token);
    } catch {
      throw new UnauthorizedException('Sessão inválida ou expirada. Faça login de novo');
    }

    const perfisPermitidos = this.reflector.getAllAndOverride<Perfil[]>(CHAVE_PERFIS, alvos);
    if (perfisPermitidos && !perfisPermitidos.includes(request.usuario.perfil)) {
      throw new ForbiddenException('Seu perfil não tem permissão para isso');
    }

    return true;
  }
}
