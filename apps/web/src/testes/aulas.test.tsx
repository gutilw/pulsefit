import type { AulaNaGrade } from '@pulsefit/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { diaEmBrasilia } from '../utils/formatar';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const amanha = diaEmBrasilia(new Date(Date.now() + 24 * 60 * 60 * 1000));
const daquiADoisDias = diaEmBrasilia(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000));

function aula(id: string, dia: string, hora: string, mudancas: Partial<AulaNaGrade> = {}) {
  const inicio = new Date(`${dia}T${hora}:00-03:00`);
  return {
    id,
    modalidadeId: 'm1',
    instrutorId: 'i1',
    salaId: 's1',
    serieId: null,
    inicio: inicio.toISOString(),
    fim: new Date(inicio.getTime() + 50 * 60_000).toISOString(),
    vagas: 20,
    vagasOcupadas: 2,
    vagasRestantes: 18,
    canceladaEm: null,
    modalidade: { id: 'm1', nome: 'Spinning', nivel: 'INTERMEDIARIO' },
    instrutor: { id: 'i1', nome: 'Ana Lima' },
    sala: { id: 's1', nome: 'Sala de Bikes', unidadeId: 'u1' },
    ...mudancas,
  } satisfies AulaNaGrade;
}

const spinning = aula('aula-1', amanha, '19:00');
const funcionalLotado = aula('aula-2', daquiADoisDias, '20:00', {
  modalidade: { id: 'm2', nome: 'Funcional', nivel: 'AVANCADO' },
  vagas: 2,
  vagasOcupadas: 2,
  vagasRestantes: 0,
});

const reserva = (status: 'CONFIRMADA' | 'ESPERA', posicaoNaFila: number | null) =>
  Response.json(
    {
      id: 'r1',
      aulaId: 'aula-1',
      alunoId: 'a1',
      status,
      canceladaEm: null,
      criadoEm: new Date().toISOString(),
      posicaoNaFila,
    },
    { status: 201 },
  );

afterEach(() => vi.unstubAllGlobals());

describe('tela de Aulas (/aulas)', () => {
  it('mostra a grade separada por dia, com horário, instrutor e vagas', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([spinning, funcionalLotado]) });
    await renderizarApp('/aulas');

    expect(await screen.findByRole('heading', { name: 'Amanhã' })).toBeInTheDocument();
    const cartao = screen.getByRole('article', { name: /Spinning/ });
    expect(cartao).toHaveTextContent('19:00 – 19:50');
    expect(cartao).toHaveTextContent('Ana Lima');
    expect(cartao).toHaveTextContent('Sala de Bikes');
    expect(cartao).toHaveTextContent('Intermediário');
    expect(cartao).toHaveTextContent('18 vagas');
    expect(within(cartao).getByRole('button', { name: 'Reservar' })).toBeInTheDocument();
  });

  it('aula lotada: mostra "Lotada" e o botão vira "Entrar na fila"', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([funcionalLotado]) });
    await renderizarApp('/aulas');

    const cartao = await screen.findByRole('article', { name: /Funcional/ });
    expect(cartao).toHaveTextContent('Lotada');
    expect(within(cartao).getByRole('button', { name: 'Entrar na fila' })).toBeInTheDocument();
  });

  it('enquanto carrega, avisa', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': () => new Promise<Response>(() => {}) });
    await renderizarApp('/aulas');

    expect(await screen.findByText('Carregando aulas...')).toBeInTheDocument();
  });

  it('sem aulas na semana: mostra uma mensagem', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([]) });
    await renderizarApp('/aulas');

    expect(await screen.findByText('Nenhuma aula nos próximos 7 dias.')).toBeInTheDocument();
  });

  it('se a API falhar: mostra o erro e um botão para tentar de novo', async () => {
    const api = fingirApi({
      ...sessaoDeAluno,
      'GET /api/aulas': Response.json({ message: 'Erro interno' }, { status: 500 }),
    });
    await renderizarApp('/aulas');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as aulas.',
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() =>
      expect(api.mock.calls.filter(([url]) => url === '/api/aulas').length).toBeGreaterThan(1),
    );
  });

  it('🎟️ reservar: chama a API e avisa "Reserva confirmada!"', async () => {
    const api = fingirApi({
      ...sessaoDeAluno,
      'GET /api/aulas': Response.json([spinning]),
      'POST /api/aulas/aula-1/reservas': reserva('CONFIRMADA', null),
    });
    await renderizarApp('/aulas');

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Reservar' }));

    expect(await within(cartao).findByRole('status')).toHaveTextContent('Reserva confirmada!');
    // e atualiza a grade (as vagas mudaram)
    await waitFor(() =>
      expect(api.mock.calls.filter(([url]) => url === '/api/aulas').length).toBe(2),
    );
  });

  it('entrar na fila: avisa a posição', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/aulas': Response.json([spinning]),
      'POST /api/aulas/aula-1/reservas': reserva('ESPERA', 2),
    });
    await renderizarApp('/aulas');

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Reservar' }));

    expect(await within(cartao).findByRole('status')).toHaveTextContent(
      'Aula lotada: você é o 2º da fila.',
    );
  });

  it('se a reserva for recusada, mostra o motivo que a API mandou', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/aulas': Response.json([spinning]),
      'POST /api/aulas/aula-1/reservas': Response.json(
        { message: 'Você precisa de uma assinatura ativa para reservar' },
        { status: 409 },
      ),
    });
    await renderizarApp('/aulas');

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Reservar' }));

    expect(await within(cartao).findByRole('alert')).toHaveTextContent(
      'Você precisa de uma assinatura ativa para reservar',
    );
  });
});
