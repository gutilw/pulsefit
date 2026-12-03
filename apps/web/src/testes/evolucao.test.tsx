import type { EvolucaoCarga, Exercicio } from '@pulsefit/contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAluno, sessaoDeInstrutor } from './renderizarApp';

const supino: Exercicio = {
  id: '55555555-5555-4555-8555-555555555555',
  nome: 'Supino reto',
  grupoMuscular: 'Peito',
};
const triceps: Exercicio = {
  id: '66666666-6666-4666-8666-666666666666',
  nome: 'Tríceps na polia',
  grupoMuscular: 'Tríceps',
};

const evolucaoDo = (exercicio: Exercicio, cargas: number[]): EvolucaoCarga => ({
  exercicio,
  pontos: cargas.map((carga, i) => ({
    dia: `2026-11-${String(10 + i * 3).padStart(2, '0')}`,
    cargaMaximaKg: carga,
    repeticoes: 8,
  })),
});

function apiDaEvolucao(exercicios: Exercicio[] = [supino, triceps]) {
  fingirApi({
    ...sessaoDeAluno,
    'GET /api/relatorios/exercicios-feitos': Response.json(exercicios),
    [`GET /api/relatorios/evolucao-carga?exercicioId=${supino.id}`]: Response.json(
      evolucaoDo(supino, [40, 42.5, 41, 45]),
    ),
    [`GET /api/relatorios/evolucao-carga?exercicioId=${triceps.id}`]: Response.json(
      evolucaoDo(triceps, [20, 22.5]),
    ),
    'GET /api/fichas/minhas': Response.json([]),
  });
}

describe('Tela "Minha evolução" (/evolucao)', () => {
  it('mostra o gráfico do primeiro exercício, a variação e o recorde', async () => {
    apiDaEvolucao();
    await renderizarApp('/evolucao');

    const tabela = await screen.findByRole('table', {
      name: 'Supino reto: maior carga de cada treino',
    });
    expect(within(tabela).getAllByRole('row')).toHaveLength(5); // cabeçalho + 4 treinos
    expect(screen.getByText(/▲ 5 kg/)).toBeInTheDocument(); // de 40 para 45
    expect(screen.getByText(/Recorde/)).toHaveTextContent(
      '45 kg (8 repetições) em 19/11 · 4 treinos',
    );
  });

  it('trocar o exercício troca o gráfico', async () => {
    apiDaEvolucao();
    await renderizarApp('/evolucao');
    await screen.findByRole('table', { name: /Supino reto/ });

    await userEvent.setup().selectOptions(screen.getByLabelText('Exercício'), triceps.id);

    expect(
      await screen.findByRole('table', { name: 'Tríceps na polia: maior carga de cada treino' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/▲ 2,5 kg/)).toBeInTheDocument();
  });

  it('sem nenhum treino registrado: convida a treinar', async () => {
    apiDaEvolucao([]);
    await renderizarApp('/evolucao');
    expect(await screen.findByText(/ainda não registrou nenhum treino/i)).toBeInTheDocument();
  });

  it('a tela de treino tem o atalho para a evolução', async () => {
    apiDaEvolucao();
    await renderizarApp('/treino');
    expect(await screen.findByRole('link', { name: /minha evolução/i })).toHaveAttribute(
      'href',
      '/evolucao',
    );
  });

  it('quem não é aluno não entra nesta tela', async () => {
    fingirApi({ ...sessaoDeInstrutor, 'GET /api/aulas': Response.json([]) });
    const { router } = await renderizarApp('/evolucao');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
  });
});
