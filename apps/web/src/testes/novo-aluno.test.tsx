import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAluno, sessaoDeRecepcao } from './renderizarApp';

const alunoCriado = {
  id: '99999999-9999-4999-8999-999999999999',
  nome: 'Maria Souza',
  cpf: '52998224725',
  nascimento: '1995-04-12T00:00:00.000Z',
  telefone: '11987654321',
  usuario: {
    id: '88888888-8888-4888-8888-888888888888',
    email: 'maria@email.com',
    perfil: 'ALUNO',
  },
  criadoEm: '2026-12-03T12:00:00.000Z',
  atualizadoEm: '2026-12-03T12:00:00.000Z',
};

/** Preenche o formulário inteiro com dados válidos (dá para trocar algum campo) */
async function preencher(mudancas: Partial<Record<string, string>> = {}) {
  const dados = {
    'Nome completo': 'Maria Souza',
    'E-mail': 'maria@email.com',
    CPF: '529.982.247-25',
    'Data de nascimento': '1995-04-12',
    'Telefone (com DDD)': '(11) 98765-4321',
    'Senha provisória': 'trocar123',
    ...mudancas,
  };
  const usuario = userEvent.setup();
  await screen.findByLabelText('Nome completo'); // a tela carrega em separado (lazy): espera ela
  for (const [rotulo, valor] of Object.entries(dados)) {
    const campo = screen.getByLabelText(rotulo);
    await usuario.clear(campo);
    if (valor) await usuario.type(campo, valor);
  }
  await usuario.click(screen.getByRole('button', { name: 'Cadastrar aluno' }));
}

describe('Cadastro de aluno no balcão (/novo-aluno)', () => {
  it('cadastra, confirma e limpa o formulário para o próximo', async () => {
    const enviados: unknown[] = [];
    fingirApi({
      ...sessaoDeRecepcao,
      'POST /api/alunos': (init) => {
        enviados.push(JSON.parse(String(init.body)));
        return Response.json(alunoCriado, { status: 201 });
      },
    });
    await renderizarApp('/novo-aluno');

    await preencher();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Maria Souza cadastrado(a)! Já pode entrar no app com maria@email.com',
    );
    expect(enviados).toEqual([
      {
        nome: 'Maria Souza',
        email: 'maria@email.com',
        cpf: '529.982.247-25',
        nascimento: '1995-04-12',
        telefone: '(11) 98765-4321',
        senha: 'trocar123',
      },
    ]);
    expect(screen.getByLabelText('Nome completo')).toHaveValue('');
  });

  it('confere antes de enviar: mostra o erro embaixo de cada campo e não envia', async () => {
    const fetch = fingirApi({ ...sessaoDeRecepcao });
    await renderizarApp('/novo-aluno');

    await preencher({ CPF: '111.111.111-11', 'Data de nascimento': '2015-01-01' });

    const cpf = screen.getByLabelText('CPF');
    expect(cpf).toHaveAttribute('aria-invalid', 'true');
    expect(cpf).toHaveAccessibleDescription('CPF inválido');
    expect(screen.getByLabelText('Data de nascimento')).toHaveAccessibleDescription(
      'O aluno precisa ter pelo menos 16 anos',
    );
    expect(fetch.mock.calls.some(([url]) => String(url) === '/api/alunos')).toBe(false);
  });

  it('CPF ou e-mail já cadastrado: mostra o aviso da API', async () => {
    fingirApi({
      ...sessaoDeRecepcao,
      'POST /api/alunos': Response.json(
        { message: 'Já existe um cadastro com esses dados (CPF ou e-mail repetido)' },
        { status: 409 },
      ),
    });
    await renderizarApp('/novo-aluno');

    await preencher();

    expect(await screen.findByRole('alert')).toHaveTextContent('CPF ou e-mail repetido');
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Maria Souza'); // não apaga o que digitou
  });

  it('a aba "Novo aluno" aparece para a recepção', async () => {
    fingirApi({ ...sessaoDeRecepcao });
    await renderizarApp('/novo-aluno');
    const abas = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(abas).getByRole('link', { name: /novo aluno/i })).toHaveAttribute(
      'href',
      '/novo-aluno',
    );
  });

  it('aluno não entra nesta tela', async () => {
    fingirApi({ ...sessaoDeAluno, 'GET /api/aulas': Response.json([]) });
    const { router } = await renderizarApp('/novo-aluno');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
  });
});
