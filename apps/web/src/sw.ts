/**
 * SERVICE WORKER do PulseFit — o "funcionário" que fica entre o app e a internet.
 *
 * Estratégias de cache (cada tipo de dado tem a sua, e o README explica o porquê):
 *
 *  - Arquivos do app (JS, CSS, ícones, fontes) → PRECACHE (cache-first): baixados na instalação,
 *    abrem na hora e funcionam sem internet. Ao publicar uma versão nova, eles são trocados.
 *  - Telas do app (navegação) → sempre o "esqueleto" do app (index.html) do cache, para abrir
 *    offline. Se nem ele estiver no cache, mostra a página offline.html.
 *  - Grade de aulas (GET /api/aulas) → STALE-WHILE-REVALIDATE: mostra a última grade guardada
 *    na hora e, em paralelo, busca a nova para a próxima vez.
 *  - Pagamentos, check-in, login e o resto da API → NETWORK-ONLY (sem cache): dado sensível
 *    ou que muda a todo momento nunca pode vir velho do cache.
 *  - Fichas de treino e treinos feitos → NÃO passam por aqui: ficam no IndexedDB (src/offline)
 *    e os treinos são enviados pela fila de sincronização (Background Sync + plano B).
 */
/// <reference lib="webworker" />
import type { AvisoPush, LoginResposta, ResultadoSync } from '@pulsefit/contracts';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  matchPrecache,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute, setCatchHandler } from 'workbox-routing';
import { NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { enviarFila, TAG_SYNC_TREINOS } from './offline/fila';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

/** O evento do Background Sync (ainda não vem nos tipos padrão do TypeScript) */
interface SyncEvent extends ExtendableEvent {
  readonly tag: string;
}

// 1. Arquivos do app (a lista é gerada no build pelo vite-plugin-pwa)
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// 2. Navegação: o app abre do cache (funciona offline); /api nunca é tratada como tela
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }),
);

// 3. Grade de aulas: mostra a guardada e atualiza por trás
registerRoute(
  ({ url, request }) => request.method === 'GET' && url.pathname === '/api/aulas',
  new StaleWhileRevalidate({
    cacheName: 'grade-de-aulas',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 7 * 24 * 60 * 60 }),
    ],
  }),
);

// 4. Todo o resto da API: só rede (pagamentos, check-in, login...)
registerRoute(({ url }) => url.pathname.startsWith('/api/'), new NetworkOnly(), 'GET');
registerRoute(({ url }) => url.pathname.startsWith('/api/'), new NetworkOnly(), 'POST');

// 5. Se uma navegação falhar de vez (nem rede, nem cache): página offline
setCatchHandler(async ({ request }) => {
  if (request.destination === 'document') {
    return (await matchPrecache('/offline.html')) ?? Response.error();
  }
  return Response.error();
});

// 6. BACKGROUND SYNC: quando a internet volta (mesmo com o app fechado), o navegador
//    acorda este Service Worker com o pedido "enviar-treinos" e ele esvazia a fila.
self.addEventListener('sync', (evento) => {
  const sync = evento as SyncEvent;
  if (sync.tag === TAG_SYNC_TREINOS) sync.waitUntil(enviarTreinosGuardados());
});

/**
 * Aqui não existe a pulseira de acesso (ela vive na memória da tela, que pode estar fechada).
 * Então o Service Worker pega uma nova com o cookie de renovação, igual a tela faz ao abrir.
 */
async function enviarTreinosGuardados() {
  const renovacao = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (!renovacao.ok) return; // sem sessão: a tela envia quando a pessoa entrar de novo
  const { accessToken, usuario } = (await renovacao.json()) as LoginResposta;

  const resumo = await enviarFila(usuario.id, async (execucoes) => {
    const res = await fetch('/api/execucoes/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ execucoes }),
    });
    if (!res.ok) throw new Error(`A API respondeu ${res.status}`);
    return (await res.json()) as ResultadoSync;
  });

  // Falhar aqui faz o navegador tentar de novo mais tarde (com intervalos cada vez maiores)
  if (resumo.pendentes > 0) throw new Error('Ainda há treinos esperando');
}

// 7. PUSH: chegou uma notificação da API (mesmo com o app fechado) → mostra na tela
self.addEventListener('push', (evento) => {
  const aviso = (evento.data?.json() ?? {}) as Partial<AvisoPush>;
  evento.waitUntil(
    self.registration.showNotification(aviso.titulo ?? 'PulseFit', {
      body: aviso.corpo ?? '',
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      lang: 'pt-BR',
      // mesma tag = substitui a anterior em vez de empilhar
      ...(aviso.tag ? { tag: aviso.tag } : {}),
      data: { url: aviso.url ?? '/' },
    }),
  );
});

// 8. Tocou na notificação: abre o app na tela certa (ou traz para a frente se já estiver aberto)
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const url = (evento.notification.data as { url?: string } | null)?.url ?? '/';
  evento.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const aberta = janelas[0];
      if (aberta) {
        await aberta.focus();
        await aberta.navigate(url);
      } else {
        await self.clients.openWindow(url);
      }
    })(),
  );
});

// 9. Versão nova: o app pergunta ao usuário e, se ele aceitar, manda "SKIP_WAITING"
self.addEventListener('message', (evento) => {
  if (evento.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
clientsClaim();
