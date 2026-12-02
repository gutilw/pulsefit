import type { MinhaReserva } from '@pulsefit/contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { desfazerPushFalso, fingirPush } from './push-falso';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const amanha = new Date(Date.now() + 24 * 60 * 60 * 1000);

const umaReserva: MinhaReserva = {
  id: 'r1',
  aulaId: 'aula-r1',
  alunoId: 'al1',
  status: 'CONFIRMADA',
  canceladaEm: null,
  criadoEm: new Date().toISOString(),
  posicaoNaFila: null,
  aula: {
    id: 'aula-r1',
    inicio: amanha.toISOString(),
    fim: new Date(amanha.getTime() + 50 * 60_000).toISOString(),
    modalidade: { nome: 'Spinning' },
    instrutor: { nome: 'Ana Lima' },
    sala: { nome: 'Sala de Bikes' },
  },
};

/** A API de mentira: sessão de aluno, as reservas e as rotas de push */
function apiComReservas(reservas: MinhaReserva[]) {
  const inscricoes: unknown[] = [];
  fingirApi({
    ...sessaoDeAluno,
    'GET /api/reservas/minhas': Response.json(reservas),
    'GET /api/push/chave-publica': Response.json({ chavePublica: 'AQID' }),
    'POST /api/push/inscricoes': (init) => {
      inscricoes.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    },
  });
  return inscricoes;
}

const convite = () => screen.queryByRole('region', { name: 'Notificações' });

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  desfazerPushFalso();
});

describe('Convite para ligar as notificações (tela de reservas)', () => {
  it('aparece para quem tem reservas e ainda não ligou; não pede permissão sozinho', async () => {
    apiComReservas([umaReserva]);
    const { notification } = fingirPush();
    await renderizarApp('/reservas');

    await waitFor(() => expect(convite()).toBeInTheDocument());
    expect(screen.getByText(/1 hora antes das suas aulas/)).toBeInTheDocument();
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });

  it('"Ativar notificações": pede a permissão, inscreve o aparelho e confirma', async () => {
    const inscricoes = apiComReservas([umaReserva]);
    const { notification } = fingirPush();
    await renderizarApp('/reservas');

    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Ativar notificações' }));

    expect(await screen.findByText(/Pronto! Você vai receber/)).toBeInTheDocument();
    expect(notification.requestPermission).toHaveBeenCalledTimes(1);
    expect(inscricoes).toHaveLength(1);
    expect(convite()).not.toBeInTheDocument();
  });

  it('"Agora não" esconde e não insiste da próxima vez', async () => {
    apiComReservas([umaReserva]);
    fingirPush();
    const primeira = await renderizarApp('/reservas');

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Agora não' }));
    expect(convite()).not.toBeInTheDocument();

    // Abrindo de novo a tela: continua escondido
    await primeira.router.navigate({ to: '/aulas' });
    await primeira.router.navigate({ to: '/reservas' });
    await screen.findByText('Spinning');
    expect(convite()).not.toBeInTheDocument();
  });

  it('não aparece: sem reservas, já ligado, bloqueado ou navegador sem suporte', async () => {
    // sem reservas
    apiComReservas([]);
    fingirPush();
    await renderizarApp('/reservas');
    await screen.findByText(/ainda não tem reservas/i);
    expect(convite()).not.toBeInTheDocument();
  });

  it.each([
    ['já ligado', { permissao: 'granted' as const, inscrito: true }],
    ['bloqueado', { permissao: 'denied' as const }],
    ['sem suporte', { semServiceWorker: true }],
  ])('não aparece quando está %s', async (_, opcoes) => {
    apiComReservas([umaReserva]);
    fingirPush(opcoes);
    await renderizarApp('/reservas');
    await screen.findByText('Spinning');
    // dá tempo de o hook conferir o estado
    await new Promise((r) => setTimeout(r, 50));
    expect(convite()).not.toBeInTheDocument();
  });
});
