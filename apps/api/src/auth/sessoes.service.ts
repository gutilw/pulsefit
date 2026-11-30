import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { UsuarioPublico } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';

export const DURACAO_SESSAO_DIAS = 30;
/** Se a MESMA pulseira velha for usada de novo depois disso, é sinal de roubo. */
const TOLERANCIA_REUSO_MS = 30_000;

/** A pulseira de renovação é aleatória e longa; guardamos só o hash dela. */
function hashDoToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

/**
 * O "GERENTE DAS SESSÕES" (pulseiras de renovação / refresh tokens).
 *
 * - abrir:    no login, cria uma pulseira de renovação válida por 30 dias
 * - renovar:  troca a pulseira velha por uma NOVA (a velha deixa de valer: "rotação")
 * - encerrar: no logout, invalida a pulseira
 *
 * Proteção contra roubo: se alguém usar uma pulseira que JÁ FOI TROCADA,
 * é sinal de que ela vazou. Aí TODAS as sessões daquele usuário são encerradas.
 */
@Injectable()
export class SessoesService {
  constructor(private readonly prisma: PrismaService) {}

  async abrir(usuarioId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.sessao.create({
      data: {
        usuarioId,
        tokenHash: hashDoToken(token),
        expiraEm: new Date(Date.now() + DURACAO_SESSAO_DIAS * 24 * 60 * 60 * 1000),
      },
    });
    return token;
  }

  /** Troca a pulseira velha por uma nova. Devolve a nova e o dono dela. */
  async renovar(tokenVelho: string): Promise<{ token: string; usuario: UsuarioPublico }> {
    const sessao = await this.prisma.sessao.findUnique({
      where: { tokenHash: hashDoToken(tokenVelho) },
      include: { usuario: { select: { id: true, email: true, perfil: true } } },
    });
    if (!sessao) throw new UnauthorizedException('Sessão inválida. Faça login de novo');

    // "Pega" a sessão só se ela ainda estiver ativa. Se duas renovações chegarem juntas,
    // só uma consegue (a outra vê count = 0).
    const { count } = await this.prisma.sessao.updateMany({
      where: { id: sessao.id, revogadaEm: null, expiraEm: { gt: new Date() } },
      data: { revogadaEm: new Date() },
    });

    if (count === 0) {
      const reusoSuspeito =
        sessao.revogadaEm && Date.now() - sessao.revogadaEm.getTime() > TOLERANCIA_REUSO_MS;
      if (reusoSuspeito) await this.encerrarTodas(sessao.usuarioId);
      throw new UnauthorizedException('Sessão expirada. Faça login de novo');
    }

    return { token: await this.abrir(sessao.usuarioId), usuario: sessao.usuario };
  }

  async encerrar(token: string): Promise<void> {
    await this.prisma.sessao.updateMany({
      where: { tokenHash: hashDoToken(token), revogadaEm: null },
      data: { revogadaEm: new Date() },
    });
  }

  async encerrarTodas(usuarioId: string): Promise<void> {
    await this.prisma.sessao.updateMany({
      where: { usuarioId, revogadaEm: null },
      data: { revogadaEm: new Date() },
    });
  }
}
