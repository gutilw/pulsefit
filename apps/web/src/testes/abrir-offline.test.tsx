import type { Ficha } from '@pulsefit/contracts';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { banco } from '../offline/banco';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const ALUNO = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'aluno@pulsefit.dev',
  perfil: 'ALUNO',
} as const;

const treinoA: Ficha = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  alunoId: '22222222-2222-4222-8222-222222222222',
  nome: 'Treino A',
  instrutor: { id: '33333333-3333-4333-8333-333333333333', nome: 'Carla' },
  versao: {
    id: 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
    numero: 1,
    validaAte: '2027-01-31',
    observacoes: null,
    criadoEm: '2026-12-01T12:00:00.000Z',
    itens: [],
  },
};

/** A internet caiu: navigator.onLine = false e todo pedido falha como sem rede */
function semInternet() {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
}

beforeEach(async () => {
  localStorage.clear();
  await banco.fichas.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Abrir o app SEM INTERNET (o bug que o teste E2E encontrou)', () => {
  it('quem já tinha entrado neste aparelho continua logado e vê a ficha guardada', async () => {
    localStorage.setItem('pulsefit:ultimo-usuario', JSON.stringify(ALUNO));
    await banco.fichas.put({ ...treinoA, usuarioId: ALUNO.id });
    semInternet();

    await renderizarApp('/treino');

    expect(await screen.findByRole('heading', { name: 'Treino A' })).toBeInTheDocument();
    expect(screen.getByText(/ficha guardada no aparelho/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Entrar' })).not.toBeInTheDocument();
  });

  it('ninguém tinha entrado neste aparelho: vai para o login', async () => {
    semInternet();
    const { router } = await renderizarApp('/treino');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
  });

  it('COM internet e sem sessão (ex.: a sessão expirou): esquece a pessoa e pede login', async () => {
    localStorage.setItem('pulsefit:ultimo-usuario', JSON.stringify(ALUNO));
    fingirApi({}); // o /auth/refresh responde 401

    const { router } = await renderizarApp('/treino');

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    expect(localStorage.getItem('pulsefit:ultimo-usuario')).toBeNull();
  });

  it('entrar lembra a pessoa no aparelho; "Sair" esquece', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/aulas': Response.json([]),
      'POST /api/auth/logout': new Response(null, { status: 204 }),
    });
    await renderizarApp('/aulas');
    expect(JSON.parse(localStorage.getItem('pulsefit:ultimo-usuario')!)).toMatchObject({
      email: 'aluno@pulsefit.dev',
    });

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sair' }));

    await vi.waitFor(() => expect(localStorage.getItem('pulsefit:ultimo-usuario')).toBeNull());
  });
});
