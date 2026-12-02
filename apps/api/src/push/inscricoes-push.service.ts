import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type {
  CancelarInscricaoPush,
  ChavePublicaPush,
  InscricaoPushEntrada,
} from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from './push.service';

@Injectable()
export class InscricoesPushService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  /** A chave PÚBLICA (a privada nunca sai do servidor) */
  chavePublica(): ChavePublicaPush {
    const chavePublica = process.env.VAPID_PUBLIC_KEY;
    if (!chavePublica) throw new ServiceUnavailableException('Notificações não configuradas');
    return { chavePublica };
  }

  /**
   * Guarda o endereço do aparelho. "upsert" = atualiza se já existe, cria se não existe.
   * O endpoint é único: o mesmo aparelho nunca aparece duas vezes, e se outra pessoa
   * entrar no mesmo celular, o aparelho passa a ser dela.
   */
  async inscrever(usuarioId: string, dados: InscricaoPushEntrada) {
    const campos = { usuarioId, p256dh: dados.keys.p256dh, auth: dados.keys.auth };
    await this.prisma.inscricaoPush.upsert({
      where: { endpoint: dados.endpoint },
      create: { endpoint: dados.endpoint, ...campos },
      update: campos,
    });
  }

  /** Para de receber neste aparelho (só apaga se o aparelho for DESTA pessoa) */
  async cancelar(usuarioId: string, dados: CancelarInscricaoPush) {
    await this.prisma.inscricaoPush.deleteMany({
      where: { endpoint: dados.endpoint, usuarioId },
    });
  }

  /** Uma notificação de teste, para a pessoa ver que funcionou */
  async testar(usuarioId: string) {
    const entregues = await this.push.avisar(usuarioId, {
      titulo: 'PulseFit 🔔',
      corpo: 'Notificações ligadas! Você vai ser avisado das suas aulas por aqui.',
      url: '/',
      tag: 'teste',
    });
    return { entregues };
  }
}
