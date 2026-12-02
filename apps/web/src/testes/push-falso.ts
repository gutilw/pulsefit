import { vi } from 'vitest';

interface Opcoes {
  /** Como a permissão está ANTES de pedir */
  permissao?: NotificationPermission;
  /** O que a pessoa responde na janelinha do navegador */
  resposta?: NotificationPermission;
  /** Este aparelho já está inscrito? */
  inscrito?: boolean;
  /** Simula o app sem Service Worker (ex.: `pnpm dev`) */
  semServiceWorker?: boolean;
}

export const ENDPOINT_FALSO = 'https://fcm.googleapis.com/fcm/send/aparelho-de-teste';

/**
 * Finge as peças do navegador que fazem o push funcionar (o jsdom não tem nenhuma):
 * Notification, PushManager e navigator.serviceWorker.
 * Devolve os "espiões" para o teste conferir o que foi chamado.
 * Desfaça no fim com `desfazerPushFalso()`.
 */
export function fingirPush(opcoes: Opcoes = {}) {
  let inscrito = opcoes.inscrito ?? false;

  const notification = {
    permission: opcoes.permissao ?? 'default',
    requestPermission: vi.fn(async () => {
      notification.permission = opcoes.resposta ?? 'granted';
      return notification.permission;
    }),
  };

  const inscricao = {
    endpoint: ENDPOINT_FALSO,
    toJSON: () => ({
      endpoint: ENDPOINT_FALSO,
      keys: { p256dh: 'chave-p256dh', auth: 'chave-auth' },
    }),
    unsubscribe: vi.fn(async () => {
      inscrito = false;
      return true;
    }),
  };

  const pushManager = {
    getSubscription: vi.fn(async () => (inscrito ? inscricao : null)),
    subscribe: vi.fn(async () => {
      inscrito = true;
      return inscricao;
    }),
  };

  vi.stubGlobal('Notification', notification);
  vi.stubGlobal('PushManager', function PushManager() {});
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: vi.fn(async () => (opcoes.semServiceWorker ? undefined : { pushManager })),
    },
  });

  return { notification, pushManager, inscricao };
}

export function desfazerPushFalso() {
  vi.unstubAllGlobals();
  // @ts-expect-error: apagando a propriedade que o fingirPush colocou
  delete navigator.serviceWorker;
}
