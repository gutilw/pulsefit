import { descartarTreino, useFilaDeTreinos } from '../offline/sincronizacao';

/**
 * Mostra os treinos que ainda estão só no aparelho:
 * - quantos estão esperando internet para serem enviados
 * - os que a API recusou (com o motivo), para a pessoa ficar sabendo
 */
export function IndicadorPendentes({ usuarioId }: { usuarioId: string }) {
  const { pendentes, rejeitados } = useFilaDeTreinos(usuarioId);

  // Nada na fila: não mostra nada
  if (pendentes.length === 0 && rejeitados.length === 0) return null;

  const quantos = pendentes.length;
  const texto =
    quantos === 1
      ? '1 treino esperando internet para ser enviado.'
      : `${quantos} treinos esperando internet para serem enviados.`;

  return (
    <div className="space-y-2 px-4 pt-3">
      {quantos > 0 && (
        <p
          role="status"
          className="rounded-lg border border-sky-800 bg-sky-950 px-3 py-2 text-sm text-sky-200"
        >
          ⏳ {texto}
        </p>
      )}

      {rejeitados.map((treino) => (
        <div
          key={treino.clientId}
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-800 bg-red-950 px-3 py-2 text-sm text-red-200"
        >
          <span>⚠️ Um treino não pôde ser salvo: {treino.motivo}</span>
          <button
            type="button"
            onClick={() => void descartarTreino(treino.clientId)}
            className="shrink-0 rounded-md bg-red-900 px-3 py-1 font-semibold text-red-100 hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            Entendi
          </button>
        </div>
      ))}
    </div>
  );
}
