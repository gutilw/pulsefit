import type { AulaDoInstrutor, Turma } from '@pulsefit/contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { diaEmBrasilia } from '../utils/formatar';
import { fingirApi, renderizarApp, sessaoDeAluno, sessaoDeInstrutor } from './renderizarApp';

const amanha = diaEmBrasilia(new Date(Date.now() + 24 * 60 * 60 * 1000));

const spinning: AulaDoInstrutor = {
  id: '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  inicio: new Date(`${amanha}T19:00:00-03:00`).toISOString(),
  fim: new Date(`${amanha}T19:50:00-03:00`).toISOString(),
  vagas: 2,
  vagasOcupadas: 2,
  naFila: 1,
  modalidade: { nome: 'Spinning' },
  sala: { nome: 'Sala de Bikes' },
};

const yoga: AulaDoInstrutor = {
  ...spinning,
  id: '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  inicio: new Date(`${amanha}T07:00:00-03:00`).toISOString(),
  fim: new Date(`${amanha}T08:00:00-03:00`).toISOString(),
  vagasOcupadas: 0,
  naFila: 0,
  modalidade: { nome: 'Yoga' },
};

const turmaDoSpinning: Turma = {
  aula: spinning,
  alunos: [
    { reservaId: 'r1', alunoId: 'a1', nome: 'Beatriz', status: 'PRESENTE', posicaoNaFila: null },
    { reservaId: 'r2', alunoId: 'a2', nome: 'Zeca', status: 'CONFIRMADA', posicaoNaFila: null },
    { reservaId: 'r3', alunoId: 'a3', nome: 'Otávio', status: 'ESPERA', posicaoNaFila: 1 },
  ],
};

function apiDoInstrutor() {
  return fingirApi({
    ...sessaoDeInstrutor,
    'GET /api/turmas': Response.json([yoga, spinning]),
    [`GET /api/turmas/${spinning.id}`]: Response.json(turmaDoSpinning),
    [`GET /api/turmas/${yoga.id}`]: Response.json({ aula: yoga, alunos: [] }),
  });
}

describe('Tela "Minhas turmas" do instrutor (/turmas)', () => {
  it('lista as aulas por dia, com vagas ocupadas e fila', async () => {
    apiDoInstrutor();
    await renderizarApp('/turmas');

    const cartao = await screen.findByRole('article', { name: 'Spinning às 19:00' });
    expect(cartao).toHaveTextContent('19:00 – 19:50 · Sala de Bikes');
    expect(cartao).toHaveTextContent('2/2 vagas');
    expect(cartao).toHaveTextContent('1 na fila');
    expect(screen.getByRole('heading', { name: 'Amanhã' })).toBeInTheDocument();
  });

  it('"Ver alunos" mostra a turma (só busca quando abre)', async () => {
    const fetch = apiDoInstrutor();
    await renderizarApp('/turmas');
    const cartao = await screen.findByRole('article', { name: 'Spinning às 19:00' });
    const pediuTurma = () =>
      fetch.mock.calls.some(([url]) => String(url) === `/api/turmas/${spinning.id}`);
    expect(pediuTurma()).toBe(false);

    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Ver alunos' }));

    const nomes = await within(cartao).findAllByRole('listitem');
    expect(nomes.map((li) => li.textContent)).toEqual([
      'BeatrizPresente',
      'ZecaConfirmado',
      'Otávio1º da fila',
    ]);
    expect(pediuTurma()).toBe(true);
    expect(within(cartao).getByRole('button', { name: 'Esconder alunos' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('aula sem ninguém: avisa', async () => {
    apiDoInstrutor();
    await renderizarApp('/turmas');
    const cartao = await screen.findByRole('article', { name: 'Yoga às 07:00' });

    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Ver alunos' }));

    expect(await within(cartao).findByText('Ninguém reservou ainda.')).toBeInTheDocument();
  });

  it('a aba "Turmas" aparece para o instrutor', async () => {
    apiDoInstrutor();
    await renderizarApp('/turmas');
    const abas = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(abas).getByRole('link', { name: /turmas/i })).toHaveAttribute('href', '/turmas');
  });

  it('aluno não entra nesta tela', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([]) });
    const { router } = await renderizarApp('/turmas');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
  });
});
