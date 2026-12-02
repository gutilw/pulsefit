import { useOnline } from '../utils/useOnline';

/** Faixa no topo da tela enquanto o aparelho estiver sem internet */
export function BannerOffline() {
  const online = useOnline();

  // Com internet, não aparece nada
  if (online) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-zinc-950"
    >
      📡 Você está offline. Mostrando o que ficou guardado no aparelho.
    </div>
  );
}
