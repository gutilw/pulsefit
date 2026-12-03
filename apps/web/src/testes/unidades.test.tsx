import type { UnidadeComDetalhes } from '@pulsefit/contracts';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const semana = [
  ...[1, 2, 3, 4, 5].map((dia) => ({ diaDaSemana: dia, abre: '06:00', fecha: '23:00' })),
  { diaDaSemana: 6, abre: '08:00', fecha: '18:00' },
];

const unidades: UnidadeComDetalhes[] = [
  {
    id: 'c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c0c0',
    nome: 'PulseFit Centro',
    cidade: 'São Paulo',
    estado: 'SP',
    capacidadeMaxima: 120,
    criadoEm: '2026-11-27T12:00:00.000Z',
    atualizadoEm: '2026-11-27T12:00:00.000Z',
    endereco: {
      logradouro: 'Avenida Paulista',
      numero: '1500',
      complemento: 'Térreo',
      bairro: 'Bela Vista',
      cep: '01310200',
    },
    horarios: semana,
  },
  {
    id: 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0',
    nome: 'PulseFit Batel',
    cidade: 'Curitiba',
    estado: 'PR',
    capacidadeMaxima: 100,
    criadoEm: '2026-11-27T12:00:00.000Z',
    atualizadoEm: '2026-11-27T12:00:00.000Z',
    endereco: null, // ainda sem endereço
    horarios: [], // nem horários
  },
];

beforeEach(() => {
  // Só o relógio é de mentira (o resto dos timers continua normal): quinta, 12h em Brasília
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-03T12:00:00-03:00'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Tela "Nossas unidades" (/unidades)', () => {
  it('mostra endereço completo, CEP com traço e a semana resumida', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/unidades': Response.json(unidades) });
    await renderizarApp('/unidades');

    const centro = await screen.findByRole('listitem', { name: 'PulseFit Centro' });
    expect(centro).toHaveTextContent('Avenida Paulista, 1500 · Térreo');
    expect(centro).toHaveTextContent('Bela Vista · São Paulo/SP · CEP 01310-200');
    expect(centro).toHaveTextContent('Segunda a Sexta: 06:00 às 23:00');
    expect(centro).toHaveTextContent('Sábado: 08:00 às 18:00');
    expect(centro).toHaveTextContent('Domingo: fechada');
  });

  it('"Aberta agora" de acordo com o horário de Brasília', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/unidades': Response.json(unidades) });
    await renderizarApp('/unidades');

    const centro = await screen.findByRole('listitem', { name: 'PulseFit Centro' });
    expect(within(centro).getByText(/Aberta agora/)).toBeInTheDocument();

    const batel = screen.getByRole('listitem', { name: 'PulseFit Batel' });
    expect(within(batel).getByText('Fechada agora')).toBeInTheDocument();
  });

  it('unidade ainda sem endereço: mostra a cidade e avisa', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/unidades': Response.json(unidades) });
    await renderizarApp('/unidades');

    const batel = await screen.findByRole('listitem', { name: 'PulseFit Batel' });
    expect(batel).toHaveTextContent('Curitiba/PR (endereço em breve)');
    expect(batel).toHaveTextContent('Segunda a Domingo: fechada');
  });

  it('o cabeçalho tem o atalho "Unidades" para qualquer perfil', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/unidades': Response.json(unidades),
      'GET /api/aulas': Response.json([]),
    });
    await renderizarApp('/aulas');
    expect(await screen.findByRole('link', { name: /unidades/i })).toHaveAttribute(
      'href',
      '/unidades',
    );
  });
});
