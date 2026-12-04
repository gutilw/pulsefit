/**
 * As portas que o E2E usa (separadas das do `pnpm dev`, para rodar junto sem atrapalhar).
 */
export const PORTA_API = 3100;
/** O site em modo desenvolvimento (rápido; sem Service Worker) */
export const PORTA_SITE = 5199;
/** O site na VERSÃO FINAL (build + preview), com Service Worker: para testar o PWA offline */
export const PORTA_SITE_FINAL = 5198;

export const SITE_FINAL = `http://localhost:${PORTA_SITE_FINAL}`;
