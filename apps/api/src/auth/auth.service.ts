import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Login, LoginResposta } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { conferirSenha } from './senha';
import { TokenService } from './token.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async login(dados: Login): Promise<LoginResposta> {
    // 1. Procurar UM usuário pelo e-mail
    const usuario = await this.prisma.usuario.findUnique({ where: { email: dados.email } });

    // 2. Se não achou OU a senha não confere → barrar
    if (!usuario || !(await conferirSenha(dados.senha, usuario.senhaHash))) {
      throw new UnauthorizedException('E-mail ou senha inválidos');
    }

    // 3. Deu certo → entregar a pulseira e os dados (sem a senha!)
    return {
      accessToken: await this.tokens.gerarAccessToken(usuario),
      usuario: {
        id: usuario.id,
        email: usuario.email,
        perfil: usuario.perfil,
      },
    };
  }
}
