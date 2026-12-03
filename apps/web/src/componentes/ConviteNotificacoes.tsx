import { useState } from 'react';
import { usePush } from '../push/usePush';

/** Lembra no aparelho que a pessoa já disse "agora não" (para não insistir) */
const CHAVE_DISPENSADO = 'pulsefit:convite-push-dispensado';

function jaDispensou() {
  try {
    return localStorage.getItem(CHAVE_DISPENSADO) === '1';
  } catch {
    return false; // navegador sem localStorage (ex.: aba anônima): tudo bem
  }
}

/**
 * 🔔 Convite para ligar as notificações, mostrado num MOMENTO QUE FAZ SENTIDO
 * (quando a pessoa está olhando as reservas dela), e nunca ao abrir o app.
 * A janelinha de permissão do navegador só aparece depois do clique em "Ativar".
 */
export function ConviteNotificacoes() {
  const push = usePush();
  const [dispensado, setDispensado] = useState(jaDispensou);
  const [acabouDeLigar, setAcabouDeLigar] = useState(false);

  async function ativar() {
    await push.ativar();
    setAcabouDeLigar(true);
  }

  function agoraNao() {
    try {
      localStorage.setItem(CHAVE_DISPENSADO, '1');
    } catch {
      // sem localStorage: só esconde por agora
    }
    setDispensado(true);
  }

  if (push.estado === 'ligado' && acabouDeLigar) {
    return (
      <p role="status" className="rounded-lg bg-green-950 px-3 py-2 text-sm text-green-200">
        ✅ Pronto! Você vai receber os avisos das suas aulas neste aparelho.
      </p>
    );
  }

  // Só convida quem ainda pode dizer "sim" (e não dispensou o convite)
  if (push.estado !== 'desligado' || dispensado) return null;

  return (
    <section
      aria-label="Notificações"
      className="grid gap-3 rounded-xl border border-green-800 bg-green-950/40 p-4"
    >
      <div>
        <p className="font-semibold">🔔 Quer ser avisado?</p>
        <p className="text-sm text-zinc-300">
          Mandamos uma notificação 1 hora antes das suas aulas e quando sair a sua vaga da lista de
          espera.
        </p>
      </div>

      {push.erro && (
        <p role="alert" className="text-sm text-red-300">
          {push.erro}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => void ativar()}
          disabled={push.ocupado}
          className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {push.ocupado ? 'Ligando...' : 'Ativar notificações'}
        </button>
        <button
          type="button"
          onClick={agoraNao}
          className="rounded-lg px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
        >
          Agora não
        </button>
      </div>
    </section>
  );
}
