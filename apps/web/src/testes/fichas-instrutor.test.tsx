import type { AlunoResumo, Exercicio, Ficha } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAluno, sessaoDeInstrutor } from './renderizarApp';

const MARIA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const alunos: AlunoResumo[] = [
  { id: MARIA, nome: 'Maria Souza' },
  { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', nome: 'João Lima' },
];
const supino: Exercicio = {
  id: '55555555-5555-4555-8555-555555555555',
  nome: 'Supino',
  grupoMuscular: 'Peito',
};
const agachamento: Exercicio = {
  id: '66666666-6666-4666-8666-666666666666',
  nome: 'Agachamento',
  grupoMuscular: 'Pernas',
};

const treinoA: Ficha = {
  id: 'f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1',
  alunoId: MARIA,
  nome: 'Treino A',
  instrutor: { id: '33333333-3333-4333-8333-333333333333', nome: 'Carla' },
  versao: {
    id: 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
    numero: 1,
    validaAte: somarDias(hojeEmBrasilia(), 20),
    observacoes: null,
    criadoEm: '2026-12-01T12:00:00.000Z',
    itens: [
      {
        id: '77777777-7777-4777-8777-777777777777',
        ordem: 1,
        exercicio: supino,
        series: 3,
        repeticoes: 10,
        cargaKg: 40,
        descansoSegundos: 90,
        observacoes: null,
      },
    ],
  },
};

/** API de mentira do instrutor; guarda o que foi enviado nos POSTs */
function apiDoInstrutor(fichasDaMaria: Ficha[] = [treinoA]) {
  const enviados: { caminho: string; corpo: Record<string, unknown> }[] = [];
  const salvar = (caminho: string, numero: number) => async (init: RequestInit) => {
    const corpo = JSON.parse(String(init.body)) as Record<string, unknown>;
    enviados.push({ caminho, corpo });
    const nome = (corpo.nome as string | undefined) ?? treinoA.nome;
    return Response.json(
      { ...treinoA, nome, versao: { ...treinoA.versao, numero } },
      { status: 201 },
    );
  };
  fingirApi({
    ...sessaoDeInstrutor,
    'GET /api/alunos/resumo': Response.json(alunos),
    'GET /api/exercicios': Response.json([agachamento, supino]),
    [`GET /api/fichas?alunoId=${MARIA}`]: Response.json(fichasDaMaria),
    'POST /api/fichas': salvar('/fichas', 1),
    [`POST /api/fichas/${treinoA.id}/versoes`]: salvar(`/fichas/${treinoA.id}/versoes`, 2),
  });
  return enviados;
}

async function escolherMaria() {
  const usuario = userEvent.setup();
  const select = await screen.findByLabelText('Aluno');
  await screen.findByRole('option', { name: 'Maria Souza' });
  await usuario.selectOptions(select, MARIA);
  return usuario;
}

describe('Tela de fichas do instrutor (/fichas)', () => {
  it('escolhe o aluno e vê as fichas dele (versão, nº de exercícios, validade)', async () => {
    apiDoInstrutor();
    await renderizarApp('/fichas');
    await escolherMaria();

    expect(await screen.findByText('Treino A')).toBeInTheDocument();
    expect(screen.getByText(/Versão 1 · 1 exercícios/)).toBeInTheDocument();
  });

  it('cria uma ficha nova para o aluno', async () => {
    const enviados = apiDoInstrutor([]);
    await renderizarApp('/fichas');
    const usuario = await escolherMaria();

    expect(await screen.findByText(/ainda não tem fichas/i)).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: '+ Nova ficha' }));

    await usuario.type(screen.getByLabelText('Nome da ficha'), 'Treino B');
    await usuario.selectOptions(screen.getByLabelText('Exercício 1'), agachamento.id);
    await usuario.clear(screen.getByLabelText('Séries do exercício 1'));
    await usuario.type(screen.getByLabelText('Séries do exercício 1'), '4');
    await usuario.type(screen.getByLabelText('Carga do exercício 1 (kg)'), '60');

    await usuario.click(screen.getByRole('button', { name: '+ Adicionar exercício' }));
    await usuario.selectOptions(screen.getByLabelText('Exercício 2'), supino.id);

    await usuario.click(screen.getByRole('button', { name: 'Criar ficha' }));

    expect(await screen.findByText(/Treino B salva \(versão 1\)/)).toBeInTheDocument();
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({
      caminho: '/fichas',
      corpo: {
        alunoId: MARIA,
        nome: 'Treino B',
        validaAte: somarDias(hojeEmBrasilia(), 30),
        observacoes: null,
        itens: [
          { exercicioId: agachamento.id, series: 4, repeticoes: 10, cargaKg: 60 },
          { exercicioId: supino.id, series: 3, cargaKg: null, descansoSegundos: 60 },
        ],
      },
    });
  });

  it('editar já começa com a versão atual e salva como versão nova', async () => {
    const enviados = apiDoInstrutor();
    await renderizarApp('/fichas');
    const usuario = await escolherMaria();

    await usuario.click(await screen.findByRole('button', { name: 'Editar Treino A' }));

    expect(screen.getByRole('heading', { name: /vai virar a versão 2/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Exercício 1')).toHaveValue(supino.id);
    expect(screen.getByLabelText('Carga do exercício 1 (kg)')).toHaveValue(40);

    await usuario.clear(screen.getByLabelText('Carga do exercício 1 (kg)'));
    await usuario.type(screen.getByLabelText('Carga do exercício 1 (kg)'), '45');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova versão' }));

    expect(await screen.findByText(/Treino A salva \(versão 2\)/)).toBeInTheDocument();
    expect(enviados[0]).toMatchObject({
      caminho: `/fichas/${treinoA.id}/versoes`,
      corpo: { itens: [{ exercicioId: supino.id, cargaKg: 45 }] },
    });
    expect(enviados[0]!.corpo).not.toHaveProperty('alunoId');
  });

  it('não envia ficha com problema: mostra o que falta', async () => {
    const enviados = apiDoInstrutor([]);
    await renderizarApp('/fichas');
    const usuario = await escolherMaria();

    await usuario.click(await screen.findByRole('button', { name: '+ Nova ficha' }));
    await usuario.type(screen.getByLabelText('Nome da ficha'), 'Treino C');
    // não escolheu o exercício
    await usuario.click(screen.getByRole('button', { name: 'Criar ficha' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Exercício 1/);
    expect(enviados).toHaveLength(0);
  });

  it('a aba "Fichas" aparece para o instrutor', async () => {
    apiDoInstrutor();
    await renderizarApp('/fichas');
    const abas = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(abas).getByRole('link', { name: /fichas/i })).toHaveAttribute('href', '/fichas');
  });

  it('aluno não entra nesta tela (volta para as aulas)', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([]) });
    const { router } = await renderizarApp('/fichas');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
  });
});
