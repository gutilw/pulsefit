/**
 * Versão "de mentira" do módulo virtual:pwa-register/react, usada SÓ nos testes
 * (o de verdade é gerado pelo vite-plugin-pwa no build e precisa de Service Worker).
 * Por padrão, diz que não há versão nova. Os testes do AvisoNovaVersao trocam isto com vi.mock.
 */
export function useRegisterSW() {
  return {
    needRefresh: [false, () => {}] as [boolean, (valor: boolean) => void],
    offlineReady: [false, () => {}] as [boolean, (valor: boolean) => void],
    updateServiceWorker: async () => {},
  };
}
