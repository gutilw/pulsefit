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
 */
/// <reference lib="webworker" />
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

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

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

// 6. Versão nova: o app pergunta ao usuário e, se ele aceitar, manda "SKIP_WAITING"
self.addEventListener('message', (evento) => {
  if (evento.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
clientsClaim();
