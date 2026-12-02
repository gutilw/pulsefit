import type { ExecucaoEntrada, Ficha } from '@pulsefit/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { banco } from '../offline/banco';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const ALUNO = '11111111-1111-4111-8111-111111111111';

const treinoA: Ficha = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  alunoId: '22222222-2222-4222-8222-222222222222',
  nome: 'Treino A',
  instrutor: { id: '33333333-3333-4333-8333-333333333333', nome: 'Carla Instrutora' },
  versao: {
    id: 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
    numero: 2,
    validaAte: '2027-01-31',
    observacoes: 'Aqueça antes',
    criadoEm: '2026-12-01T12:00:00.000Z',
    itens: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        ordem: 1,
        exercicio: {
          id: '55555555-5555-4555-8555-555555555555',
          nome: 'Supino',
          grupoMuscular: 'Peito',
        },
        series: 2,
        repeticoes: 10,
        cargaKg: 40,
        descansoSegundos: 90,
        observacoes: null,
      },
      {
        id: '66666666-6666-4666-8666-666666666666',
        ordem: 2,
        exercicio: {
          id: '77777777-7777-4777-8777-777777777777',
          nome: 'Prancha',
          grupoMuscular: 'Abdômen',
        },
        series: 1,
        repeticoes: 1,
        cargaKg: null,
        descansoSegundos: 45,
        observacoes: '40 segundos',
      },
    ],
  },
};

const treinoB: Ficha = {
  ...treinoA,
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  nome: 'Treino B',
  versao: {
    ...treinoA.versao,
    id: 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1',
    itens: [
      {
        ...treinoA.versao.itens[0]!,
        id: '88888888-8888-4888-8888-888888888888',
        exercicio: {
          id: '99999999-9999-4999-8999-999999999999',
          nome: 'Agachamento',
          grupoMuscular: 'Pernas',
        },
      },
    ],
  },
};

/** Guarda o que o app mandou para POST /execucoes/sync */
function apiDeSync() {
  const enviados: ExecucaoEntrada[] = [];
  const rota = async (init: RequestInit) => {
    const { execucoes } = JSON.parse(String(init.body)) as { execucoes: ExecucaoEntrada[] };
    enviados.push(...execucoes);
    return Response.json({
      resultados: execucoes.map((e) => ({ clientId: e.clientId, status: 'SALVA', motivo: null })),
    });
  };
  return { enviados, rota };
}

beforeEach(async () => {
  await banco.fila.clear();
  await banco.fichas.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Tela "Treino de hoje" (/treino)', () => {
  it('mostra a ficha com o que o instrutor passou, já preenchido', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/fichas/minhas': Response.json([treinoA]) });
    await renderizarApp('/treino');

    expect(await screen.findByRole('heading', { name: 'Treino A' })).toBeInTheDocument();
    expect(screen.getByText(/31\/01\/2027/)).toBeInTheDocument();
    expect(screen.getByText(/Aqueça antes/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1. Supino' })).toBeInTheDocument();
    expect(screen.getByText(/2 × 10 · 40 kg/)).toBeInTheDocument();

    expect(screen.getByLabelText('Repetições da série 2 de Supino')).toHaveValue(10);
    expect(screen.getByLabelText('Carga da série 2 de Supino (kg)')).toHaveValue(40);
    expect(screen.getByLabelText('Carga da série 1 de Prancha (kg)')).toHaveValue(0);
  });

  it('"Concluir treino" só libera depois de marcar alguma série', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/fichas/minhas': Response.json([treinoA]) });
    await renderizarApp('/treino');

    const concluir = await screen.findByRole('button', { name: /concluir treino/i });
    expect(concluir).toBeDisabled();

    await userEvent.setup().click(screen.getByLabelText('Série 1 de Supino feita'));
    expect(concluir).toBeEnabled();
  });

  it('com internet: envia só as séries marcadas, com o que o aluno ajustou', async () => {
    const sync = apiDeSync();
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/fichas/minhas': Response.json([treinoA]),
      'POST /api/execucoes/sync': sync.rota,
    });
    await renderizarApp('/treino');
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByLabelText('Série 1 de Supino feita'));
    await usuario.click(screen.getByLabelText('Série 2 de Supino feita'));
    // Na 2ª série ele só aguentou 8 repetições com 42,5 kg
    await usuario.clear(screen.getByLabelText('Repetições da série 2 de Supino'));
    await usuario.type(screen.getByLabelText('Repetições da série 2 de Supino'), '8');
    await usuario.clear(screen.getByLabelText('Carga da série 2 de Supino (kg)'));
    await usuario.type(screen.getByLabelText('Carga da série 2 de Supino (kg)'), '42.5');
    await usuario.click(screen.getByRole('button', { name: /concluir treino/i }));

    expect(await screen.findByText(/treino registrado/i)).toBeInTheDocument();
    await waitFor(() => expect(sync.enviados).toHaveLength(1));
    expect(sync.enviados[0]).toMatchObject({
      versaoId: treinoA.versao.id,
      series: [
        { itemId: treinoA.versao.itens[0]!.id, numero: 1, repeticoes: 10, cargaKg: 40 },
        { itemId: treinoA.versao.itens[0]!.id, numero: 2, repeticoes: 8, cargaKg: 42.5 },
      ],
    });
    // Chegou na API: a fila do aparelho esvazia
    await waitFor(async () => expect(await banco.fila.count()).toBe(0));
    // O formulário volta ao começo (nada marcado)
    expect(screen.getByLabelText('Série 1 de Supino feita')).not.toBeChecked();
  });

  it('SEM internet: o treino fica guardado no aparelho e o indicador mostra que está esperando', async () => {
    const sync = apiDeSync();
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/fichas/minhas': Response.json([treinoA]),
      'POST /api/execucoes/sync': sync.rota,
    });
    await renderizarApp('/treino');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false); // a internet caiu
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByLabelText('Série 1 de Prancha feita'));
    await usuario.click(screen.getByRole('button', { name: /concluir treino/i }));

    expect(await screen.findByText(/treino registrado/i)).toBeInTheDocument();
    expect(await screen.findByText(/1 treino esperando internet/)).toBeInTheDocument();
    expect(sync.enviados).toHaveLength(0);
    const [naFila] = await banco.fila.toArray();
    expect(naFila).toMatchObject({
      usuarioId: ALUNO,
      status: 'PENDENTE',
      execucao: { versaoId: treinoA.versao.id, series: [{ numero: 1, repeticoes: 1, cargaKg: 0 }] },
    });
  });

  it('abrindo SEM internet: usa a ficha guardada no aparelho e avisa', async () => {
    await banco.fichas.put({ ...treinoA, usuarioId: ALUNO });
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/fichas/minhas': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await renderizarApp('/treino');

    expect(await screen.findByRole('heading', { name: 'Treino A' })).toBeInTheDocument();
    expect(screen.getByText(/ficha guardada no aparelho/i)).toBeInTheDocument();
  });

  it('com mais de uma ficha: dá para escolher', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/fichas/minhas': Response.json([treinoA, treinoB]) });
    await renderizarApp('/treino');

    const escolha = await screen.findByRole('group', { name: 'Escolher ficha' });
    expect(screen.getByRole('heading', { name: 'Treino A' })).toBeInTheDocument();

    await userEvent.setup().click(within(escolha).getByRole('button', { name: 'Treino B' }));

    expect(screen.getByRole('heading', { name: 'Treino B' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1. Agachamento' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '1. Supino' })).not.toBeInTheDocument();
  });

  it('sem ficha: explica o que fazer', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/fichas/minhas': Response.json([]) });
    await renderizarApp('/treino');
    expect(await screen.findByText(/ainda não tem uma ficha/i)).toBeInTheDocument();
  });

  it('a aba "Treino" aparece para o aluno', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/fichas/minhas': Response.json([treinoA]) });
    await renderizarApp('/treino');
    const abas = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(abas).getByRole('link', { name: /treino/i })).toHaveAttribute('href', '/treino');
  });
});
