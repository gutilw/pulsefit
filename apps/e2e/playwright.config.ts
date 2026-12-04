import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

/**
 * TESTE E2E (de ponta a ponta): um navegador de verdade usando o app de verdade,
 * com a API e o banco de verdade.
 *
 * Para não atrapalhar o `pnpm dev` de quem está programando, ele sobe tudo SEPARADO:
 * - banco pulsefit_e2e (recriado do zero a cada rodada)
 * - API na porta 3100 e site na 5199
 *
 * Rodar: pnpm e2e        (ou pnpm e2e:ver, para assistir com a interface do Playwright)
 */
try {
  process.loadEnvFile(path.resolve(import.meta.dirname, '../../.env'));
} catch {
  // no CI as variáveis já vêm do ambiente
}

import { PORTA_API, PORTA_SITE, PORTA_SITE_FINAL } from './portas';

const bancoE2e = new URL(
  process.env.DATABASE_URL ?? 'postgresql://pulsefit:pulsefit@localhost:5432/pulsefit',
);
bancoE2e.pathname = '/pulsefit_e2e';

/** process.env sem os valores vazios (o Playwright quer só textos) */
const ambiente = (extra: Record<string, string>) => ({
  ...(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined)) as Record<
    string,
    string
  >),
  ...extra,
});

export default defineConfig({
  testDir: './testes',
  timeout: 60_000,
  workers: 1, // um banco só: um teste por vez
  reporter: [['list']],
  use: {
    ...devices['Pixel 7'], // celular: o app é mobile-first
    baseURL: `http://localhost:${PORTA_SITE}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure', // se falhar, guarda o "filme" do teste para investigar
  },
  webServer: [
    {
      // prepara o banco e sobe a API (robôs desligados: o teste não depende de horário)
      command: 'pnpm exec tsx ../e2e/preparar-banco.ts && pnpm exec nest start',
      cwd: '../api',
      url: `http://localhost:${PORTA_API}/health`,
      env: ambiente({
        DATABASE_URL: bancoE2e.toString(),
        PORT: String(PORTA_API),
        DESATIVAR_JOBS: '1',
      }),
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      // o site, apontando para a API do E2E (--bypass-lock: pode rodar junto do pnpm dev)
      command: `pnpm exec vite --port ${PORTA_SITE} --strictPort --bypass-lock`,
      cwd: '../web',
      url: `http://localhost:${PORTA_SITE}`,
      env: ambiente({ API_URL: `http://localhost:${PORTA_API}` }),
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      // o site na VERSÃO FINAL, com Service Worker (só existe no build): para os testes offline.
      // Monta numa pasta própria (dist-e2e) para não mexer no dist de quem está programando.
      command: `pnpm exec vite build --outDir dist-e2e --emptyOutDir && pnpm exec vite preview --outDir dist-e2e --port ${PORTA_SITE_FINAL} --strictPort`,
      cwd: '../web',
      url: `http://localhost:${PORTA_SITE_FINAL}`,
      env: ambiente({ API_URL: `http://localhost:${PORTA_API}` }),
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
});
