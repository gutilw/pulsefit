import type { ExecucaoEntrada, Ficha } from '@pulsefit/contracts';
import { Dexie, type EntityTable } from 'dexie';

/**
 * Um treino esperando para ir para a API.
 * - PENDENTE: ainda não foi (sem internet, ou deu erro de rede) → tenta de novo depois
 * - REJEITADA: a API recusou (o motivo diz por quê) → não adianta reenviar, mostrar para a pessoa
 */
export interface TreinoNaFila {
  clientId: string;
  /** De quem é (se outra pessoa logar no mesmo celular, os treinos não se misturam) */
  usuarioId: string;
  execucao: ExecucaoEntrada;
  status: 'PENDENTE' | 'REJEITADA';
  motivo: string | null;
  guardadoEm: string;
}

/** Uma ficha guardada no aparelho, para abrir o treino sem internet */
export interface FichaGuardada extends Ficha {
  usuarioId: string;
}

/**
 * 🗄️ O BANCO DE DADOS DENTRO DO NAVEGADOR (IndexedDB, pela biblioteca Dexie).
 * Funciona sem internet e continua lá depois de fechar o app.
 * Também é lido pelo Service Worker (Background Sync), por isso não usa nada de tela.
 */
export const banco = new Dexie('pulsefit') as Dexie & {
  fichas: EntityTable<FichaGuardada, 'id'>;
  fila: EntityTable<TreinoNaFila, 'clientId'>;
};

// Versão 1 do banco: a chave vem primeiro, depois os campos com índice (para buscar rápido)
banco.version(1).stores({
  fichas: 'id, usuarioId',
  fila: 'clientId, [usuarioId+status]',
});
