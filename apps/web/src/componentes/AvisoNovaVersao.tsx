import { useRegisterSW } from 'virtual:pwa-register/react';

/** De quanto em quanto tempo o app pergunta ao servidor se saiu versão nova */
const VERIFICAR_A_CADA_MS = 60 * 60 * 1000; // 1 hora

/**
 * 🔄 AVISO DE VERSÃO NOVA (e quem registra o Service Worker).
 *
 * Quando uma versão nova do app é publicada, o Service Worker novo fica "esperando".
 * Em vez de trocar a tela no meio do uso, o app mostra este aviso e só atualiza
 * quando a pessoa tocar em "Atualizar".
 */
export function AvisoNovaVersao() {
  const {
    needRefresh: [temVersaoNova, setTemVersaoNova],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      if (registro) setInterval(() => void registro.update(), VERIFICAR_A_CADA_MS);
    },
  });

  if (!temVersaoNova) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-24 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-zinc-700 bg-zinc-900 p-4 shadow-xl"
    >
      <p className="text-sm">🔄 Nova versão do PulseFit disponível.</p>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => setTemVersaoNova(false)}
          className="rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800"
        >
          Depois
        </button>
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-500"
        >
          Atualizar
        </button>
      </div>
    </div>
  );
}
