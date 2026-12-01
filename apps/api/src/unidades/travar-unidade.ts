import type { Transacao } from '../aulas/travar-aula';

export interface UnidadeTravada {
  id: string;
  nome: string;
  capacidadeMaxima: number;
}

/**
 * 🔒 A CATRACA DA UNIDADE (mesma ideia da catraca da aula).
 *
 * Trava a linha da unidade até o fim da transação. Assim, se dois alunos passarem o QR
 * ao mesmo tempo com a unidade quase cheia, um espera o outro terminar e já enxerga a
 * lotação atualizada — e a unidade nunca passa da capacidade.
 *
 * Devolve null se a unidade não existir.
 */
export async function travarUnidade(
  tx: Transacao,
  unidadeId: string,
): Promise<UnidadeTravada | null> {
  const linhas = await tx.$queryRaw<UnidadeTravada[]>`
    SELECT "id", "nome", "capacidadeMaxima"
    FROM "Unidade"
    WHERE "id" = ${unidadeId}::uuid
    FOR UPDATE
  `;
  return linhas[0] ?? null;
}
