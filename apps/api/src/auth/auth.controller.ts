import { Body, Controller, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { loginSchema, type Login, type LoginResposta } from '@pulsefit/contracts';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AuthService } from './auth.service';
import { apagarCookieSessao, gravarCookieSessao, NOME_COOKIE_SESSAO } from './cookie-sessao';
import { Publico } from './permissoes.decorators';
import { SessoesService } from './sessoes.service';
import { TokenService } from './token.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessoes: SessoesService,
    private readonly tokens: TokenService,
  ) {}

  // Confere e-mail e senha, entrega a pulseira de ACESSO (no corpo)
  // e a pulseira de RENOVAÇÃO (num cookie que o JavaScript não lê)
  @Publico()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dados: Login,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResposta> {
    const resposta = await this.authService.login(dados);
    gravarCookieSessao(res, await this.sessoes.abrir(resposta.usuario.id));
    return resposta;
  }

  // Troca a pulseira de renovação por uma nova + uma pulseira de acesso nova (sem pedir senha)
  @Publico()
  @Post('refresh')
  @HttpCode(200)
  async renovar(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResposta> {
    const tokenVelho: string | undefined = req.cookies?.[NOME_COOKIE_SESSAO];
    if (!tokenVelho) throw new UnauthorizedException('Faça login para continuar');

    try {
      const { token, usuario } = await this.sessoes.renovar(tokenVelho);
      gravarCookieSessao(res, token);
      return { accessToken: await this.tokens.gerarAccessToken(usuario), usuario };
    } catch (erro) {
      apagarCookieSessao(res);
      throw erro;
    }
  }

  // Sair: invalida a pulseira de renovação e apaga o cookie
  @Publico()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token: string | undefined = req.cookies?.[NOME_COOKIE_SESSAO];
    if (token) await this.sessoes.encerrar(token);
    apagarCookieSessao(res);
  }
}
