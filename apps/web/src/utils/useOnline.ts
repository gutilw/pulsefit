import { useSyncExternalStore } from 'react';

/**
 * Diz ao React como "assinar" as mudanças de conexão:
 * o navegador dispara 'online' quando a internet volta e 'offline' quando ela cai.
 * O React chama `avisar` e o componente é redesenhado.
 */
function assinar(avisar: () => void) {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  // Ao sair da tela, o React chama esta função para parar de escutar
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
}

/** true = tem internet; false = está offline */
export function useOnline() {
  // useSyncExternalStore: o jeito do React de ler um valor que vive FORA dele (aqui, o navegador)
  return useSyncExternalStore(assinar, () => navigator.onLine);
}
