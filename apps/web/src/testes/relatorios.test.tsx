import type { Inadimplencia, ModalidadeProcurada, Ocupacao, Picos } from '@pulsefit/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAdmin, sessaoDeAluno } from './renderizarApp';

const CENTRO = 'c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c0c0';
const SAVASSI = '5a5a5a5a-5a5a-45a5-85a5-5a5a5a5a5a5a';

const unidades = [
  { id: CENTRO, nome: 'PulseFit Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
  {
    id: SAVASSI,
    nome: 'PulseFit Savassi',
    cidade: 'Belo Horizonte',
    estado: 'MG',
    capacidadeMaxima: 80,
  },
];

const inadimplencia: Inadimplencia = {
  valorEmAbertoCentavos: 89940,
  mensalidadesVencidas: 6,
  alunosComAssinatura: 20,
  alunosSuspensos: 3,
  percentualSuspensos: 15,
};

const picosDe = (unidadeId: string, checkins: number): Picos => ({
  unidadeId,
  semanas: 8,
  celulas: [{ diaDaSemana: 1, hora: 18, checkins }],
});

const modalidades = (dias: number): ModalidadeProcurada[] => [
  { modalidadeId: 'm1', nome: 'Spinning', reservas: dias === 7 ? 40 : 160, naFila: 12 },
  { modalidadeId: 'm2', nome: 'Yoga', reservas: dias === 7 ? 20 : 90, naFila: 0 },
];

const ocupacao: Ocupacao = {
  porModalidade: [
    { id: 'm1', nome: 'Spinning', aulas: 24, ocupacaoMedia: 0.98 },
    { id: 'm2', nome: 'Yoga', aulas: 24, ocupacaoMedia: 0.54 },
  ],
  porInstrutor: [{ id: 'i1', nome: 'Bruno Costa', aulas: 24, ocupacaoMedia: 0.98 }],
};

function apiDosRelatorios() {
  return fingirApi({
    ...sessaoDeAdmin,
    'GET /api/unidades': Response.json(unidades),
    'GET /api/relatorios/inadimplencia': Response.json(inadimplencia),
    [`GET /api/relatorios/picos?unidadeId=${CENTRO}&semanas=8`]: Response.json(picosDe(CENTRO, 52)),
    [`GET /api/relatorios/picos?unidadeId=${SAVASSI}&semanas=8`]: Response.json(
      picosDe(SAVASSI, 7),
    ),
    'GET /api/relatorios/modalidades?dias=7': Response.json(modalidades(7)),
    'GET /api/relatorios/modalidades?dias=30': Response.json(modalidades(30)),
    'GET /api/relatorios/ocupacao?dias=7': Response.json(ocupacao),
    'GET /api/relatorios/ocupacao?dias=30': Response.json(ocupacao),
  });
}

const cartao = (nome: string) => screen.findByRole('region', { name: nome });

describe('Tela de relatórios do admin (/relatorios)', () => {
  it('inadimplência: valor em atraso e % de alunos suspensos', async () => {
    apiDosRelatorios();
    await renderizarApp('/relatorios');

    const c = await cartao('Inadimplência');
    await waitFor(() => expect(c).toHaveTextContent(/R\$\s*899,40/));
    expect(c).toHaveTextContent('6 mensalidades vencidas');
    expect(c).toHaveTextContent('15%');
    expect(c).toHaveTextContent('3 de 20');
  });

  it('horários de pico: mapa de calor da 1ª unidade, e troca ao escolher outra', async () => {
    apiDosRelatorios();
    await renderizarApp('/relatorios');

    expect(await screen.findByTitle('Seg, 18h: 52 entradas')).toBeInTheDocument();

    await userEvent.setup().selectOptions(screen.getByLabelText('Unidade'), SAVASSI);

    expect(await screen.findByTitle('Seg, 18h: 7 entradas')).toBeInTheDocument();
  });

  it('modalidades mais procuradas e ocupação; o período muda os números', async () => {
    apiDosRelatorios();
    await renderizarApp('/relatorios');

    const procuradas = await cartao('Modalidades mais procuradas');
    await waitFor(() => expect(procuradas).toHaveTextContent('160 reservas'));
    expect(procuradas).toHaveTextContent('12 na fila');

    const ocupacaoCartao = await cartao('Ocupação das aulas');
    await waitFor(() => expect(ocupacaoCartao).toHaveTextContent('98%'));
    expect(within(ocupacaoCartao).getByText('Bruno Costa')).toBeInTheDocument();
    expect(ocupacaoCartao).toHaveTextContent('54%');

    await userEvent.setup().click(screen.getByRole('button', { name: '7 dias' }));
    await waitFor(() => expect(procuradas).toHaveTextContent('40 reservas'));
  });

  it('a aba "Relatórios" aparece para o admin', async () => {
    apiDosRelatorios();
    await renderizarApp('/relatorios');
    const abas = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(abas).getByRole('link', { name: /relatórios/i })).toHaveAttribute(
      'href',
      '/relatorios',
    );
  });

  it('aluno não entra nesta tela (volta para as aulas)', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([]) });
    const { router } = await renderizarApp('/relatorios');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
  });
});
