import type { ExecucaoEntrada, ResultadoSync } from '@pulsefit/contracts';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { api } from '../api/cliente';
import { banco, type TreinoNaFila } from './banco';
import { enviarFila, guardarTreino, TAG_SYNC_TREINOS, type EnviarLote } from './fila';

/** Pela tela: usa o mensageiro do app (que já cuida da pulseira e da renovação) */
const enviarPelaTela: EnviarLote = (execucoes) =>
  api<ResultadoSync>('/execucoes/sync', { metodo: 'POST', corpo: { execucoes } });

/** Manda agora o que estiver pendente (se não houver internet, nada acontece) */
export function sincronizarAgora(usuarioId: string) {
  return enviarFila(usuarioId, enviarPelaTela);
}

/**
 * ✅ Registra um treino feito: GUARDA no aparelho primeiro (nunca se perde) e depois tenta enviar.
 * Se não houver internet, quem envia depois é:
 * - o Background Sync (Chrome/Android: o navegador acorda o Service Worker quando a internet volta,
 *   mesmo com o app fechado), ou
 * - o plano B (useSincronizacaoAutomatica): quando a internet volta ou o app é aberto de novo.
 */
export async function registrarTreino(usuarioId: string, execucao: ExecucaoEntrada) {
  await guardarTreino(usuarioId, execucao);
  await pedirBackgroundSync();
  if (navigator.onLine) void sincronizarAgora(usuarioId);
}

type RegistroComSync = ServiceWorkerRegistration & {
  sync?: { register(tag: string): Promise<void> };
};

/** Pede ao navegador: "quando tiver internet, acorde o Service Worker para enviar os treinos" */
async function pedirBackgroundSync() {
  try {
    const registro = (await navigator.serviceWorker?.getRegistration()) as
      RegistroComSync | undefined;
    await registro?.sync?.register(TAG_SYNC_TREINOS);
  } catch {
    // Navegador sem Background Sync (Firefox, Safari): o plano B cuida
  }
}

/**
 * 🔁 PLANO B (para navegadores sem Background Sync, e reforço nos outros):
 * envia os pendentes ao abrir o app, quando a internet volta e quando o app volta a aparecer na tela.
 * Repetir não tem problema: a API reconhece o clientId e não duplica.
 */
export function useSincronizacaoAutomatica(usuarioId: string | null) {
  useEffect(() => {
    if (!usuarioId) return;
    const tentar = () => {
      if (navigator.onLine) void sincronizarAgora(usuarioId);
    };
    const aoVoltarParaATela = () => {
      if (document.visibilityState === 'visible') tentar();
    };

    tentar();
    window.addEventListener('online', tentar);
    document.addEventListener('visibilitychange', aoVoltarParaATela);
    return () => {
      window.removeEventListener('online', tentar);
      document.removeEventListener('visibilitychange', aoVoltarParaATela);
    };
  }, [usuarioId]);
}

/**
 * Os treinos desta pessoa que ainda estão no aparelho (atualiza sozinho quando a fila muda).
 * - pendentes: esperando internet
 * - rejeitados: a API recusou (com o motivo)
 */
export function useFilaDeTreinos(usuarioId: string | null) {
  const fila = useLiveQuery(
    () => (usuarioId ? banco.fila.where('usuarioId').equals(usuarioId).toArray() : []),
    [usuarioId],
  );
  const lista: TreinoNaFila[] = fila ?? [];
  return {
    carregando: fila === undefined,
    pendentes: lista.filter((t) => t.status === 'PENDENTE'),
    rejeitados: lista.filter((t) => t.status === 'REJEITADA'),
  };
}

/** Tira da fila um treino rejeitado (a pessoa já viu o aviso) */
export function descartarTreino(clientId: string) {
  return banco.fila.delete(clientId);
}
