import { beforeEach, describe, expect, it, vi } from 'vitest';

// Finge a biblioteca web-push: nada sai pela internet de verdade
const webpush = vi.hoisted(() => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));
vi.mock('web-push', () => ({ default: webpush }));

import {
  criarEnviadorPush,
  EnviadorDesligado,
  EnviadorWebPush,
  type DestinoPush,
} from './enviador-push';

const destino: DestinoPush = {
  endpoint: 'https://web.push.apple.com/aparelho',
  p256dh: 'chave',
  auth: 'segredo',
};
const aviso = { titulo: 'PulseFit', corpo: 'Oi!', url: '/' };
const chaves = { publica: 'pub', privada: 'priv', assunto: 'mailto:contato@pulsefit.dev' };

/** Um erro como o que a web-push lança quando o serviço de push responde com um código */
const respostaDoServico = (statusCode: number) =>
  Object.assign(new Error(`HTTP ${statusCode}`), { statusCode });

beforeEach(() => {
  webpush.setVapidDetails.mockReset();
  webpush.sendNotification.mockReset();
  vi.unstubAllEnvs();
});

describe('EnviadorWebPush', () => {
  it('configura as chaves VAPID e manda o aviso em JSON, com validade de 12 h', async () => {
    webpush.sendNotification.mockResolvedValue({ statusCode: 201 });
    const enviador = new EnviadorWebPush(chaves);

    expect(await enviador.enviar(destino, aviso)).toBe('ENTREGUE');
    expect(webpush.setVapidDetails).toHaveBeenCalledWith(
      'mailto:contato@pulsefit.dev',
      'pub',
      'priv',
    );
    expect(webpush.sendNotification).toHaveBeenCalledWith(
      { endpoint: destino.endpoint, keys: { p256dh: 'chave', auth: 'segredo' } },
      JSON.stringify(aviso),
      { TTL: 12 * 60 * 60 },
    );
  });

  it.each([404, 410])(
    'o serviço responde %i (aparelho não existe mais): EXPIRADA, para apagar o endereço',
    async (status) => {
      webpush.sendNotification.mockRejectedValue(respostaDoServico(status));
      expect(await new EnviadorWebPush(chaves).enviar(destino, aviso)).toBe('EXPIRADA');
    },
  );

  it.each([429, 500, 503])(
    'erro temporário (%i): lança (o endereço NÃO é apagado; tenta de novo da próxima vez)',
    async (status) => {
      webpush.sendNotification.mockRejectedValue(respostaDoServico(status));
      await expect(new EnviadorWebPush(chaves).enviar(destino, aviso)).rejects.toThrow();
    },
  );

  it('sem internet no servidor (erro sem código): também lança', async () => {
    webpush.sendNotification.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(new EnviadorWebPush(chaves).enviar(destino, aviso)).rejects.toThrow(
      'ECONNREFUSED',
    );
  });
});

describe('criarEnviadorPush (escolhe pelo .env)', () => {
  it('com as chaves VAPID: o enviador de verdade', () => {
    vi.stubEnv('VAPID_PUBLIC_KEY', 'pub');
    vi.stubEnv('VAPID_PRIVATE_KEY', 'priv');
    expect(criarEnviadorPush()).toBeInstanceOf(EnviadorWebPush);
  });

  it('sem as chaves: desligado (não manda nada e não quebra)', async () => {
    vi.stubEnv('VAPID_PUBLIC_KEY', '');
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    const enviador = criarEnviadorPush();
    expect(enviador).toBeInstanceOf(EnviadorDesligado);
    expect(await enviador.enviar(destino, aviso)).toBe('ENTREGUE');
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });
});
