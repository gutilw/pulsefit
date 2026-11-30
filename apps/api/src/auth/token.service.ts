import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Perfil } from '@pulsefit/contracts';

/** O que vai "escrito" dentro da pulseira (token). */
export interface DadosDoToken {
  sub: string; // id do usuário ("subject")
  perfil: Perfil;
}

/**
 * A "fábrica de pulseiras": cria e confere os tokens de acesso (JWT).
 * O token é assinado com o JWT_SECRET; se alguém mexer nele, a assinatura não bate.
 */
@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  /** Cria uma pulseira válida por 15 minutos. */
  gerarAccessToken(usuario: { id: string; perfil: Perfil }): Promise<string> {
    const dados: DadosDoToken = { sub: usuario.id, perfil: usuario.perfil };
    return this.jwt.signAsync(dados);
  }

  /** Confere a pulseira. Se for falsa ou vencida, lança erro. */
  verificarAccessToken(token: string): Promise<DadosDoToken> {
    return this.jwt.verifyAsync<DadosDoToken>(token);
  }
}
