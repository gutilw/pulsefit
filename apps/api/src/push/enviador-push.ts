import { Logger } from '@nestjs/common';
import type { AvisoPush } from '@pulsefit/contracts';
import webpush from 'web-push';

/** Para onde mandar: o "endereço de entrega" de um aparelho */
export interface DestinoPush {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * - ENTREGUE: o serviço de push aceitou (o celular recebe quando estiver ligado)
 * - EXPIRADA: o aparelho cancelou a inscrição (app desinstalado, permissão tirada) → apagar
 */
export type ResultadoEnvio = 'ENTREGUE' | 'EXPIRADA';

/**
 * QUEM ENTREGA a notificação. É uma "peça trocável":
 * - de verdade: EnviadorWebPush (protocolo Web Push, chaves VAPID)
 * - sem chaves configuradas (ex.: nos testes): EnviadorDesligado, que não manda nada
 * Nos testes, dá para espiar o envio com vi.spyOn(app.get(EnviadorPush), 'enviar').
 */
export abstract class EnviadorPush {
  abstract enviar(destino: DestinoPush, aviso: AvisoPush): Promise<ResultadoEnvio>;
}

export class EnviadorWebPush extends EnviadorPush {
  constructor(chaves: { publica: string; privada: string; assunto: string }) {
    super();
    webpush.setVapidDetails(chaves.assunto, chaves.publica, chaves.privada);
  }

  async enviar(destino: DestinoPush, aviso: AvisoPush): Promise<ResultadoEnvio> {
    try {
      await webpush.sendNotification(
        { endpoint: destino.endpoint, keys: { p256dh: destino.p256dh, auth: destino.auth } },
        JSON.stringify(aviso),
        { TTL: 60 * 60 * 12 }, // se o celular estiver desligado, a notificação espera até 12h
      );
      return 'ENTREGUE';
    } catch (erro) {
      // 404/410: esse endereço não existe mais (a pessoa desinstalou ou bloqueou)
      const status = (erro as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return 'EXPIRADA';
      throw erro;
    }
  }
}

export class EnviadorDesligado extends EnviadorPush {
  private readonly logger = new Logger('Push');
  private avisou = false;

  async enviar(): Promise<ResultadoEnvio> {
    if (!this.avisou) {
      this.logger.warn('Push desligado: configure VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY no .env');
      this.avisou = true;
    }
    return 'ENTREGUE';
  }
}

/** Escolhe o enviador conforme o .env */
export function criarEnviadorPush(): EnviadorPush {
  const publica = process.env.VAPID_PUBLIC_KEY;
  const privada = process.env.VAPID_PRIVATE_KEY;
  if (!publica || !privada) return new EnviadorDesligado();
  return new EnviadorWebPush({
    publica,
    privada,
    assunto: process.env.VAPID_SUBJECT ?? 'mailto:contato@pulsefit.dev',
  });
}
