import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAdmin, sessaoDeAluno } from './renderizarApp';

const cadastros = {
  'GET /api/modalidades': Response.json([
    { id: 'm1', nome: 'Spinning', nivel: 'INTERMEDIARIO', descricao: null },
    { id: 'm2', nome: 'Yoga', nivel: 'INICIANTE', descricao: null },
  ]),
  'GET /api/instrutores': Response.json([
    { id: 'i1', nome: 'Ana Lima', modalidades: [{ id: 'm1', nome: 'Spinning' }] },
    { id: 'i2', nome: 'Bruno Reis', modalidades: [{ id: 'm2', nome: 'Yoga' }] },
  ]),
  'GET /api/salas': Response.json([
    { id: 's1', unidadeId: 'u1', nome: 'Sala de Bikes', capacidade: 20 },
  ]),
  'GET /api/unidades': Response.json([{ id: 'u1', nome: 'PulseFit Centro' }]),
};

/** O corpo JSON que foi enviado para um endereço */
function corpoEnviado(api: ReturnType<typeof fingirApi>, url: string) {
  const chamada = api.mock.calls.find(([u, init]) => u === url && init?.method === 'POST');
  return chamada ? JSON.parse(chamada[1]!.body as string) : undefined;
}

/** Preenche modalidade, instrutor, sala, data e hora */
async function preencherAula(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.selectOptions(await screen.findByRole('combobox', { name: 'Modalidade' }), 'm1');
  await usuario.selectOptions(screen.getByRole('combobox', { name: 'Instrutor' }), 'i1');
  await usuario.selectOptions(screen.getByRole('combobox', { name: 'Sala' }), 's1');
  await usuario.type(screen.getByLabelText('Data'), '2027-01-05');
  await usuario.clear(screen.getByLabelText('Hora'));
  await usuario.type(screen.getByLabelText('Hora'), '19:00');
}

afterEach(() => vi.unstubAllGlobals());

describe('tela Gerenciar (/gerenciar)', () => {
  it('o ADMIN vê a aba "Gerenciar"; o aluno não', async () => {
    fingirApi({ ...sessaoDeAdmin, ...cadastros, 'GET /api/aulas': Response.json([]) });
    await renderizarApp('/aulas');
    expect(await screen.findByRole('link', { name: /Gerenciar/ })).toBeInTheDocument();
  });

  it('aluno que digita /gerenciar é mandado para as aulas', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([]) });
    const { router } = await renderizarApp('/gerenciar');

    await waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
    expect(screen.queryByRole('link', { name: /Gerenciar/ })).toBeNull();
  });

  it('o instrutor só aparece para a modalidade que ele dá', async () => {
    fingirApi({ ...sessaoDeAdmin, ...cadastros });
    await renderizarApp('/gerenciar');
    const usuario = userEvent.setup();

    await usuario.selectOptions(await screen.findByRole('combobox', { name: 'Modalidade' }), 'm2');
    const instrutor = screen.getByRole('combobox', { name: 'Instrutor' });
    expect(instrutor).toHaveTextContent('Bruno Reis');
    expect(instrutor).not.toHaveTextContent('Ana Lima');
  });

  it('a sala mostra também a unidade', async () => {
    fingirApi({ ...sessaoDeAdmin, ...cadastros });
    await renderizarApp('/gerenciar');

    expect(
      await screen.findByRole('option', { name: 'Sala de Bikes — PulseFit Centro' }),
    ).toBeInTheDocument();
  });

  it('📅 cria UMA aula: envia para /aulas com data, hora e fuso de Brasília', async () => {
    const api = fingirApi({
      ...sessaoDeAdmin,
      ...cadastros,
      'POST /api/aulas': Response.json({ id: 'nova' }, { status: 201 }),
    });
    await renderizarApp('/gerenciar');
    const usuario = userEvent.setup();

    await preencherAula(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Criar aula' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Aula criada!');
    expect(corpoEnviado(api, '/api/aulas')).toEqual({
      modalidadeId: 'm1',
      instrutorId: 'i1',
      salaId: 's1',
      inicio: '2027-01-05T19:00:00-03:00',
      duracaoMin: 50,
      vagas: 20,
    });
  });

  it('🔁 cria uma SÉRIE: toda terça e quinta até o fim de fevereiro', async () => {
    const api = fingirApi({
      ...sessaoDeAdmin,
      ...cadastros,
      'POST /api/aulas/serie': Response.json(
        { serieId: 'x', quantidade: 16, aulas: [] },
        { status: 201 },
      ),
    });
    await renderizarApp('/gerenciar');
    const usuario = userEvent.setup();

    await preencherAula(usuario);
    await usuario.click(screen.getByRole('checkbox', { name: 'Repetir toda semana' }));
    await usuario.click(screen.getByRole('checkbox', { name: 'Ter' }));
    await usuario.click(screen.getByRole('checkbox', { name: 'Qui' }));
    await usuario.type(screen.getByLabelText('Repetir até'), '2027-02-28');
    await usuario.click(screen.getByRole('button', { name: 'Criar série' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Série criada: 16 aulas.');
    expect(corpoEnviado(api, '/api/aulas/serie')).toEqual({
      modalidadeId: 'm1',
      instrutorId: 'i1',
      salaId: 's1',
      diasDaSemana: [2, 4],
      hora: '19:00',
      de: '2027-01-05',
      ate: '2027-02-28',
      duracaoMin: 50,
      vagas: 20,
    });
  });

  it('🛡️ conflito de horário: mostra a mensagem da API', async () => {
    fingirApi({
      ...sessaoDeAdmin,
      ...cadastros,
      'POST /api/aulas': Response.json(
        { message: 'A sala já tem uma aula nesse horário' },
        { status: 409 },
      ),
    });
    await renderizarApp('/gerenciar');
    const usuario = userEvent.setup();

    await preencherAula(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Criar aula' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A sala já tem uma aula nesse horário',
    );
  });
});
