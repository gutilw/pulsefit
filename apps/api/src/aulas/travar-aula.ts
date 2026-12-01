import type { PrismaService } from '../prisma/prisma.service';

/** O "tx" que o Prisma entrega dentro de um $transaction */
export type Transacao = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

export interface AulaTravada {
  id: string;
  inicio: Date;
  vagas: number;
  vagasOcupadas: number;
  canceladaEm: Date | null;
}

/**
 * 🔒 A CATRACA DA AULA.
 *
 * Lê a aula e TRAVA a linha dela até o fim da transação (SELECT ... FOR UPDATE).
 * Se outra pessoa tentar reservar ou cancelar a MESMA aula ao mesmo tempo, ela
 * ESPERA na catraca até a primeira terminar — e aí já enxerga as vagas atualizadas.
 *
 * É isso que garante que, com 1 vaga e 20 pessoas clicando juntas, só UMA fica com ela.
 * (Só funciona dentro de um $transaction: a trava dura até a transação acabar.)
 *
 * Devolve null se a aula não existir.
 */
export async function travarAula(tx: Transacao, aulaId: string): Promise<AulaTravada | null> {
  const linhas = await tx.$queryRaw<AulaTravada[]>`
    SELECT "id", "inicio", "vagas", "vagasOcupadas", "canceladaEm"
    FROM "Aula"
    WHERE "id" = ${aulaId}::uuid
    FOR UPDATE
  `;
  return linhas[0] ?? null;
}
