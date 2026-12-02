import { z } from 'zod';

/** GET /push/chave-publica: a chave que o navegador precisa para se inscrever */
export const chavePublicaPushSchema = z.object({
  chavePublica: z.string().min(1),
});
export type ChavePublicaPush = z.infer<typeof chavePublicaPushSchema>;

/**
 * POST /push/inscricoes: o "endereço de entrega" que o navegador gerou.
 * É exatamente o formato de `inscricao.toJSON()` no navegador (PushSubscription).
 */
export const inscricaoPushSchema = z.object({
  endpoint: z.url('Endereço de push inválido'),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});
export type InscricaoPushEntrada = z.infer<typeof inscricaoPushSchema>;

/** DELETE /push/inscricoes: parar de receber neste aparelho */
export const cancelarInscricaoPushSchema = z.object({
  endpoint: z.url('Endereço de push inválido'),
});
export type CancelarInscricaoPush = z.infer<typeof cancelarInscricaoPushSchema>;

/** O conteúdo de uma notificação (o Service Worker mostra e, no toque, abre a `url`) */
export const avisoPushSchema = z.object({
  titulo: z.string(),
  corpo: z.string(),
  /** Tela do app que abre ao tocar na notificação, ex.: "/reservas" */
  url: z.string().startsWith('/'),
  /** Notificações com a mesma tag se substituem (não empilham) */
  tag: z.string().optional(),
});
export type AvisoPush = z.infer<typeof avisoPushSchema>;
