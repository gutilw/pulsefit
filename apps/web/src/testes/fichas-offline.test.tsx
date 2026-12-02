import type { Ficha } from '@pulsefit/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessao } from '../api/sessao';
import { banco } from '../offline/banco';
import { useMinhasFichas } from '../offline/fichas';
import { fingirApi } from './renderizarApp';

const ANA = '11111111-1111-4111-8111-111111111111';

const umaFicha = (nome: string): Ficha => ({
  id: crypto.randomUUID(),
  alunoId: '22222222-2222-4222-8222-222222222222',
  nome,
  instrutor: { id: '33333333-3333-4333-8333-333333333333', nome: 'Instrutor' },
  versao: {
    id: crypto.randomUUID(),
    numero: 1,
    validaAte: '2027-01-31',
    observacoes: null,
    criadoEm: '2026-12-01T12:00:00.000Z',
    itens: [],
  },
});

function abrir() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const envolver = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useMinhasFichas(ANA), { wrapper: envolver });
}

beforeEach(async () => {
  await banco.fichas.clear();
  sessao.definirToken('pulseira');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useMinhasFichas (fichas que funcionam offline)', () => {
  it('com internet: mostra as da API e guarda uma cópia no aparelho', async () => {
    const fichas = [umaFicha('Treino A'), umaFicha('Treino B')];
    fingirApi({ 'GET /api/fichas/minhas': Response.json(fichas) });

    const { result } = abrir();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ fichas, doAparelho: false });
    expect(await banco.fichas.count()).toBe(2);
  });

  it('sem internet: mostra a cópia guardada (e avisa que veio do aparelho)', async () => {
    fingirApi({ 'GET /api/fichas/minhas': Response.json([umaFicha('Treino A')]) });
    const primeira = abrir();
    await waitFor(() => expect(primeira.result.current.isSuccess).toBe(true));
    primeira.unmount();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { result } = abrir();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.doAparelho).toBe(true);
    expect(result.current.data?.fichas.map((f) => f.nome)).toEqual(['Treino A']);
  });

  it('a API trocou as fichas: a cópia guardada é substituída (a antiga some)', async () => {
    fingirApi({ 'GET /api/fichas/minhas': Response.json([umaFicha('Antiga')]) });
    const primeira = abrir();
    await waitFor(() => expect(primeira.result.current.isSuccess).toBe(true));
    primeira.unmount();

    fingirApi({ 'GET /api/fichas/minhas': Response.json([umaFicha('Nova')]) });
    const segunda = abrir();
    await waitFor(() => expect(segunda.result.current.isSuccess).toBe(true));

    const guardadas = await banco.fichas.toArray();
    expect(guardadas.map((f) => f.nome)).toEqual(['Nova']);
  });

  it('sem internet e nada guardado: mostra erro', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { result } = abrir();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it('a API recusou (403): mostra o erro, não a cópia', async () => {
    await banco.fichas.put({ ...umaFicha('Guardada'), usuarioId: ANA });
    fingirApi({
      'GET /api/fichas/minhas': Response.json({ message: 'Sem permissão' }, { status: 403 }),
    });

    const { result } = abrir();

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
