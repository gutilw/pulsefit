import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// Onde está a API (o teste E2E sobe uma API própria em outra porta)
const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [
    // Lê a pasta src/routes e gera o mapa das telas (src/routeTree.gen.ts)
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    // 📲 PWA: o app vira instalável e funciona offline
    VitePWA({
      strategies: 'injectManifest', // o Service Worker é NOSSO (src/sw.ts)
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt', // versão nova: pergunta antes de atualizar
      injectRegister: false, // quem registra é o componente AvisoNovaVersao
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'offline.html'],
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'] },
      devOptions: { enabled: false }, // em desenvolvimento, sem Service Worker (evita cache confuso)
      manifest: {
        name: 'PulseFit',
        short_name: 'PulseFit',
        description: 'Sua academia no bolso: aulas, reservas, check-in e treinos.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#09090b',
        background_color: '#09090b',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        // Atalhos: segurar o ícone do app na tela inicial mostra estas opções
        shortcuts: [
          {
            name: 'Meu QR',
            short_name: 'Meu QR',
            description: 'Mostrar o QR de check-in',
            url: '/meu-qr',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Treino de hoje',
            short_name: 'Treino',
            description: 'Abrir a ficha de treino de hoje',
            url: '/treino',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    // Tudo que o app pedir em /api/... é repassado para a API (porta 3000).
    // Ex.: /api/health  →  http://localhost:3000/health
    proxy: {
      '/api': {
        target: API_URL,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  // `vite preview` (testar a versão final com Service Worker) usa a mesma ponte
  preview: {
    port: 4173,
    // Deixa abrir pelo túnel HTTPS temporário (para testar o PWA no celular)
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': {
        target: API_URL,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // Nos testes não há Service Worker: o módulo virtual do PWA vira uma versão de mentira
    alias: {
      'virtual:pwa-register/react': new URL('./src/testes/pwa-register-falso.ts', import.meta.url)
        .pathname,
    },
  },
});
