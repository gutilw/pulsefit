import type { MinhaReserva, ResultadoCancelamento } from '@pulsefit/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { diaEmBrasilia } from '../utils/formatar';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const UMA_HORA = 60 * 60 * 1000;
const amanha = diaEmBrasilia(new Date(Date.now() + 24 * UMA_HORA));

function reserva(
  id: string,
  inicio: Date,
  mudancas: Partial<MinhaReserva> = {},
  modalidade = 'Spinning',
): MinhaReserva {
  return {
    id,
    aulaId: `aula-${id}`,
    alunoId: 'al1',
    status: 'CONFIRMADA',
    canceladaEm: null,
    criadoEm: new Date().toISOString(),
    posicaoNaFila: null,
    aula: {
      id: `aula-${id}`,
      inicio: inicio.toISOString(),
      fim: new Date(inicio.getTime() + 50 * 60_000).toISOString(),
      modalidade: { nome: modalidade },
      instrutor: { nome: 'Ana Lima' },
      sala: { nome: 'Sala de Bikes' },
    },
    ...mudancas,
  };
}

const spinningAmanha = reserva('r1', new Date(`${amanha}T19:00:00-03:00`));
const yogaNaFila = reserva(
  'r2',
  new Date(`${amanha}T07:00:00-03:00`),
  { status: 'ESPERA', posicaoNaFila: 2 },
  'Yoga',
);

function cancelamento(status: 'CANCELADA' | 'FALTA', bloqueadoAte: string | null = null) {
  return Response.json({
    reserva: {
      id: 'r1',
      aulaId: 'aula-r1',
      alunoId: 'al1',
      status,
      canceladaEm: new Date().toISOString(),
      criadoEm: new Date().toISOString(),
    },
    promovida: null,
    bloqueadoAte,
  } satisfies ResultadoCancelamento);
}

afterEach(() => vi.unstubAllGlobals());

describe('tela Minhas reservas (/reservas)', () => {
  it('lista as reservas por dia, com a situação de cada uma', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/reservas/minhas': Response.json([yogaNaFila, spinningAmanha]),
    });
    await renderizarApp('/reservas');

    expect(await screen.findByRole('heading', { name: 'Amanhã' })).toBeInTheDocument();
    const spinning = screen.getByRole('article', { name: /Spinning/ });
    expect(spinning).toHaveTextContent('19:00 – 19:50');
    expect(spinning).toHaveTextContent('Ana Lima');
    expect(spinning).toHaveTextContent('Sala de Bikes');
    expect(spinning).toHaveTextContent('Confirmada');
    expect(screen.getByRole('article', { name: /Yoga/ })).toHaveTextContent('Na fila: 2º');
  });

  it('sem reservas: avisa e oferece um link para as aulas', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/reservas/minhas': Response.json([]) });
    await renderizarApp('/reservas');

    expect(await screen.findByText('Você ainda não tem reservas.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver aulas' })).toHaveAttribute('href', '/aulas');
  });

  it('cancelar pede confirmação; "Voltar" desiste sem chamar a API', async () => {
    const api = fingirApi({
      ...sessaoDeAluno,
      'GET /api/reservas/minhas': Response.json([spinningAmanha]),
    });
    await renderizarApp('/reservas');
    const usuario = userEvent.setup();

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    await usuario.click(within(cartao).getByRole('button', { name: 'Cancelar reserva' }));
    expect(within(cartao).getByText('Tem certeza?')).toBeInTheDocument();
    await usuario.click(within(cartao).getByRole('button', { name: 'Voltar' }));

    expect(within(cartao).getByRole('button', { name: 'Cancelar reserva' })).toBeInTheDocument();
    expect(api.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('❌ cancelar: chama a API, avisa e a reserva some da lista', async () => {
    let cancelou = false;
    const api = fingirApi({
      ...sessaoDeAluno,
      'GET /api/reservas/minhas': () => Response.json(cancelou ? [] : [spinningAmanha]),
      'DELETE /api/reservas/r1': () => {
        cancelou = true;
        return cancelamento('CANCELADA');
      },
    });
    await renderizarApp('/reservas');
    const usuario = userEvent.setup();

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    await usuario.click(within(cartao).getByRole('button', { name: 'Cancelar reserva' }));
    await usuario.click(within(cartao).getByRole('button', { name: 'Sim, cancelar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Reserva cancelada.');
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
    expect(
      api.mock.calls.some(([url, init]) => url === '/api/reservas/r1' && init?.method === 'DELETE'),
    ).toBe(true);
  });

  it('⏰ faltando menos de 2h: avisa que cancelar conta como falta', async () => {
    const emUmaHora = reserva('r3', new Date(Date.now() + UMA_HORA));
    fingirApi({ ...sessaoDeAluno, 'GET /api/reservas/minhas': Response.json([emUmaHora]) });
    await renderizarApp('/reservas');

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    expect(cartao).toHaveTextContent('Faltam menos de 2h: cancelar agora conta como falta.');
  });

  it('cancelou em cima da hora e foi bloqueado: avisa a falta e o bloqueio', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/reservas/minhas': Response.json([spinningAmanha]),
      'DELETE /api/reservas/r1': cancelamento('FALTA', `${amanha}T13:00:00.000Z`),
    });
    await renderizarApp('/reservas');
    const usuario = userEvent.setup();

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    await usuario.click(within(cartao).getByRole('button', { name: 'Cancelar reserva' }));
    await usuario.click(within(cartao).getByRole('button', { name: 'Sim, cancelar' }));

    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('Cancelada em cima da hora: contou como falta.');
    expect(aviso).toHaveTextContent('Você não poderá reservar até');
  });

  it('se o cancelamento falhar, mostra o motivo no cartão', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/reservas/minhas': Response.json([spinningAmanha]),
      'DELETE /api/reservas/r1': Response.json({ message: 'A aula já começou' }, { status: 409 }),
    });
    await renderizarApp('/reservas');
    const usuario = userEvent.setup();

    const cartao = await screen.findByRole('article', { name: /Spinning/ });
    await usuario.click(within(cartao).getByRole('button', { name: 'Cancelar reserva' }));
    await usuario.click(within(cartao).getByRole('button', { name: 'Sim, cancelar' }));

    expect(await within(cartao).findByRole('alert')).toHaveTextContent('A aula já começou');
  });

  it('se não carregar: mostra o erro', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/reservas/minhas': Response.json({ message: 'x' }, { status: 500 }),
    });
    await renderizarApp('/reservas');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar suas reservas.',
    );
  });
});
