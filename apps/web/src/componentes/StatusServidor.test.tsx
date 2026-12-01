import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusServidor } from './StatusServidor.tsx';

// Coloca o componente dentro do "QueryClientProvider", igual ao main.tsx faz.
function renderizar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <StatusServidor />
    </QueryClientProvider>,
  );
}

// "Finge" ser a API: em vez de ir ao servidor de verdade, o fetch devolve o que a gente mandar.
function fingirApi(resposta: Response | Error) {
  const fetchFalso = vi.fn(() =>
    resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta),
  );
  vi.stubGlobal('fetch', fetchFalso);
  return fetchFalso;
}

afterEach(() => vi.unstubAllGlobals());

describe('<StatusServidor />', () => {
  it('pergunta para /api/health', async () => {
    const fetchFalso = fingirApi(
      Response.json({ status: 'ok', timestamp: new Date().toISOString() }),
    );
    renderizar();
    await screen.findByText(/online/i);
    expect(fetchFalso).toHaveBeenCalledWith('/api/health');
  });

  it('mostra "Verificando..." enquanto espera a resposta', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    ); // nunca responde
    renderizar();
    expect(screen.getByText(/verificando/i)).toBeInTheDocument();
  });

  it('mostra "Servidor online" quando a API responde ok', async () => {
    fingirApi(Response.json({ status: 'ok', timestamp: new Date().toISOString() }));
    renderizar();
    expect(await screen.findByText(/servidor online/i)).toBeInTheDocument();
  });

  it('mostra "Servidor offline" quando a API não responde', async () => {
    fingirApi(new TypeError('Failed to fetch'));
    renderizar();
    expect(await screen.findByText(/servidor offline/i)).toBeInTheDocument();
  });
});
