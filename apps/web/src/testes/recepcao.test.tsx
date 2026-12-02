import type { ResultadoCheckin } from '@pulsefit/contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fingirApi,
  fluxoSse,
  renderizarApp,
  sessaoDeAluno,
  sessaoDeRecepcao,
} from './renderizarApp';

// Nos testes não há câmera: o leitor vira um botão que "finge" ler este QR
const { QR_LIDO } = vi.hoisted(() => ({ QR_LIDO: 'qr-lido-pela-camera' }));
vi.mock('../componentes/LeitorQr', () => ({
  LeitorQr: ({ aoLer }: { aoLer: (texto: string) => void }) => (
    <button type="button" onClick={() => aoLer(QR_LIDO)}>
      Simular leitura da câmera
    </button>
  ),
}));

const unidades = [
  { id: 'u1', nome: 'PulseFit Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
  { id: 'u2', nome: 'PulseFit Savassi', cidade: 'BH', estado: 'MG', capacidadeMaxima: 80 },
];

const entradaLiberada: ResultadoCheckin = {
  checkin: {
    id: 'c1',
    alunoId: 'a1',
    unidadeId: 'u1',
    entrada: new Date().toISOString(),
    saida: null,
  },
  aluno: { id: 'a1', nome: 'Maria Souza' },
  presencas: [{ aulaId: 'aula1', modalidade: 'Spinning' }],
  lotacao: { unidadeId: 'u1', lotacao: 13, capacidadeMaxima: 120 },
};

/** O corpo JSON enviado num POST */
function corpoEnviado(api: ReturnType<typeof fingirApi>, url: string) {
  const chamada = api.mock.calls.find(([u, init]) => u === url && init?.method === 'POST');
  return chamada ? JSON.parse(chamada[1]!.body as string) : undefined;
}

beforeEach(() => {
  try {
    localStorage.clear();
  } catch {
    /* sem localStorage: tudo bem */
  }
});
afterEach(() => vi.unstubAllGlobals());

describe('tela da Recepção (/recepcao)', () => {
  it('a recepção vê a aba "Recepção"; o aluno não entra na tela', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([]) });
    const { router } = await renderizarApp('/recepcao');

    await waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
    expect(screen.queryByRole('link', { name: /Recepção/ })).toBeNull();
  });

  it('📡 mostra a lotação AO VIVO e atualiza sozinha', async () => {
    const sse = fluxoSse({ unidadeId: 'u1', lotacao: 12, capacidadeMaxima: 120 });
    fingirApi({
      ...sessaoDeRecepcao,
      'GET /api/unidades': Response.json(unidades),
      'GET /api/unidades/u1/lotacao/stream': sse.resposta,
    });
    await renderizarApp('/recepcao');

    expect(await screen.findByText('12 de 120 pessoas')).toBeInTheDocument();

    sse.enviar({ unidadeId: 'u1', lotacao: 13, capacidadeMaxima: 120 }); // alguém entrou!
    expect(await screen.findByText('13 de 120 pessoas')).toBeInTheDocument();
  });

  it('📷 leu o QR pela câmera: registra a entrada e mostra o aluno e as presenças', async () => {
    const api = fingirApi({
      ...sessaoDeRecepcao,
      'GET /api/unidades': Response.json(unidades),
      'GET /api/unidades/u1/lotacao/stream': fluxoSse().resposta,
      'POST /api/checkins': Response.json(entradaLiberada, { status: 201 }),
    });
    await renderizarApp('/recepcao');

    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Simular leitura da câmera' }));

    const aviso = await screen.findByRole('status', { name: 'Resultado do check-in' });
    expect(aviso).toHaveTextContent('Entrada liberada: Maria Souza');
    expect(aviso).toHaveTextContent('Presença confirmada: Spinning');
    expect(corpoEnviado(api, '/api/checkins')).toEqual({ qr: QR_LIDO, unidadeId: 'u1' });
  });

  it('⌨️ sem câmera: dá para colar o código do QR', async () => {
    const api = fingirApi({
      ...sessaoDeRecepcao,
      'GET /api/unidades': Response.json(unidades),
      'GET /api/unidades/u1/lotacao/stream': fluxoSse().resposta,
      'POST /api/checkins': Response.json(entradaLiberada, { status: 201 }),
    });
    await renderizarApp('/recepcao');
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('Código do QR'), 'codigo-colado');
    await usuario.click(screen.getByRole('button', { name: 'Registrar entrada' }));

    expect(await screen.findByText(/Entrada liberada: Maria Souza/)).toBeInTheDocument();
    expect(corpoEnviado(api, '/api/checkins')).toEqual({ qr: 'codigo-colado', unidadeId: 'u1' });
  });

  it('🚫 entrada recusada: mostra o motivo', async () => {
    fingirApi({
      ...sessaoDeRecepcao,
      'GET /api/unidades': Response.json(unidades),
      'GET /api/unidades/u1/lotacao/stream': fluxoSse().resposta,
      'POST /api/checkins': Response.json(
        { message: 'A assinatura do aluno não está ativa' },
        { status: 409 },
      ),
    });
    await renderizarApp('/recepcao');

    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Simular leitura da câmera' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Entrada recusada: A assinatura do aluno não está ativa',
    );
  });

  it('🚶 registrar a saída de quem acabou de entrar', async () => {
    const api = fingirApi({
      ...sessaoDeRecepcao,
      'GET /api/unidades': Response.json(unidades),
      'GET /api/unidades/u1/lotacao/stream': fluxoSse().resposta,
      'POST /api/checkins': Response.json(entradaLiberada, { status: 201 }),
      'POST /api/checkins/c1/saida': Response.json({
        checkin: { ...entradaLiberada.checkin, saida: new Date().toISOString() },
        lotacao: { unidadeId: 'u1', lotacao: 12, capacidadeMaxima: 120 },
      }),
    });
    await renderizarApp('/recepcao');
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('button', { name: 'Simular leitura da câmera' }));
    await usuario.click(await screen.findByRole('button', { name: 'Registrar saída' }));

    expect(await screen.findByText(/Saída registrada: Maria Souza/)).toBeInTheDocument();
    expect(
      api.mock.calls.some(([u, init]) => u === '/api/checkins/c1/saida' && init?.method === 'POST'),
    ).toBe(true);
  });

  it('trocar a unidade: os check-ins passam a ir para a unidade escolhida', async () => {
    const api = fingirApi({
      ...sessaoDeRecepcao,
      'GET /api/unidades': Response.json(unidades),
      'GET /api/unidades/u1/lotacao/stream': fluxoSse().resposta,
      'GET /api/unidades/u2/lotacao/stream': fluxoSse({
        unidadeId: 'u2',
        lotacao: 4,
        capacidadeMaxima: 80,
      }).resposta,
      'POST /api/checkins': Response.json(entradaLiberada, { status: 201 }),
    });
    await renderizarApp('/recepcao');
    const usuario = userEvent.setup();

    await usuario.selectOptions(await screen.findByRole('combobox', { name: 'Unidade' }), 'u2');
    expect(await screen.findByText('4 de 80 pessoas')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Simular leitura da câmera' }));
    await waitFor(() => expect(corpoEnviado(api, '/api/checkins')?.unidadeId).toBe('u2'));
  });
});
