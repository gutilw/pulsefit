import type { ExecucaoEntrada, ResultadoSync } from '@pulsefit/contracts';
import { banco } from './banco';

/** O "nome" do pedido de Background Sync (a tela pede, o Service Worker escuta) */
export const TAG_SYNC_TREINOS = 'enviar-treinos';

/** Quem de fato manda o lote para a API (a tela e o Service Worker têm jeitos diferentes) */
export type EnviarLote = (execucoes: ExecucaoEntrada[]) => Promise<ResultadoSync>;

export interface ResumoDoEnvio {
  enviados: number;
  rejeitados: number;
  /** Quantos continuam esperando (deu erro de rede no meio) */
  pendentes: number;
}

/** O lote máximo que a API aceita de uma vez */
const TAMANHO_DO_LOTE = 50;

/** Guarda um treino no aparelho. Ele fica PENDENTE até a API confirmar. */
export async function guardarTreino(usuarioId: string, execucao: ExecucaoEntrada) {
  await banco.fila.put({
    clientId: execucao.clientId,
    usuarioId,
    execucao,
    status: 'PENDENTE',
    motivo: null,
    guardadoEm: new Date().toISOString(),
  });
}

/** Quantos treinos desta pessoa ainda não chegaram na API */
export function contarPendentes(usuarioId: string) {
  return banco.fila.where({ usuarioId, status: 'PENDENTE' }).count();
}

let envioEmAndamento: Promise<ResumoDoEnvio> | null = null;

/**
 * 📤 Esvazia a fila: manda os treinos PENDENTES em lotes e aplica a resposta.
 * - SALVA ou JA_EXISTIA → chegou na API → sai da fila
 * - REJEITADA → fica guardado como REJEITADA (com o motivo), para a pessoa ver
 * - erro de rede → nada muda, tenta de novo na próxima vez
 *
 * Se for chamada de novo enquanto já está enviando, espera o envio atual (não manda em dobro).
 */
export function enviarFila(usuarioId: string, enviar: EnviarLote): Promise<ResumoDoEnvio> {
  envioEmAndamento ??= (async () => {
    const resumo: ResumoDoEnvio = { enviados: 0, rejeitados: 0, pendentes: 0 };
    try {
      const pendentes = await banco.fila
        .where({ usuarioId, status: 'PENDENTE' })
        .sortBy('guardadoEm');

      for (let i = 0; i < pendentes.length; i += TAMANHO_DO_LOTE) {
        const lote = pendentes.slice(i, i + TAMANHO_DO_LOTE);
        const { resultados } = await enviar(lote.map((t) => t.execucao));

        await banco.transaction('rw', banco.fila, async () => {
          for (const r of resultados) {
            if (r.status === 'REJEITADA') {
              await banco.fila.update(r.clientId, { status: 'REJEITADA', motivo: r.motivo });
              resumo.rejeitados++;
            } else {
              await banco.fila.delete(r.clientId);
              resumo.enviados++;
            }
          }
        });
      }
    } catch {
      // Sem internet ou API fora do ar: os que faltaram continuam PENDENTES
    } finally {
      envioEmAndamento = null;
    }
    resumo.pendentes = await contarPendentes(usuarioId);
    return resumo;
  })();
  return envioEmAndamento;
}
