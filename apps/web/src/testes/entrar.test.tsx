import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const loginOk = Response.json({
  accessToken: 'pulseira',
  usuario: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'aluno@pulsefit.dev',
    perfil: 'ALUNO',
  },
});

afterEach(() => vi.unstubAllGlobals());

describe('tela de login (/entrar)', () => {
  it('quem não está logado e tenta abrir /aulas é levado para o login', async () => {
    fingirApi({});
    await renderizarApp('/aulas');

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('tem campos de e-mail e senha com rótulos (acessibilidade)', async () => {
    fingirApi({});
    await renderizarApp('/entrar');

    expect(await screen.findByLabelText('E-mail')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
  });

  it('login certo: vai para as aulas, com a barra de abas do aluno', async () => {
    const api = fingirApi({ 'POST /api/auth/login': loginOk });
    const { router } = await renderizarApp('/entrar');
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('E-mail'), 'aluno@pulsefit.dev');
    await usuario.type(screen.getByLabelText('Senha'), 'pulsefit123');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
    expect(
      await screen.findByRole('navigation', { name: 'Navegação principal' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Reservas/ })).toBeInTheDocument();

    const pedido = api.mock.calls.find(([url]) => url === '/api/auth/login')!;
    expect(JSON.parse(pedido[1]!.body as string)).toEqual({
      email: 'aluno@pulsefit.dev',
      senha: 'pulsefit123',
    });
  });

  it('senha errada: mostra a mensagem da API e continua no login', async () => {
    fingirApi({
      'POST /api/auth/login': Response.json(
        { message: 'E-mail ou senha inválidos' },
        { status: 401 },
      ),
    });
    const { router } = await renderizarApp('/entrar');
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('E-mail'), 'aluno@pulsefit.dev');
    await usuario.type(screen.getByLabelText('Senha'), 'chute');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha inválidos');
    expect(router.state.location.pathname).toBe('/entrar');
  });

  it('enquanto envia, o botão mostra "Entrando..." e fica desativado', async () => {
    let responder: (r: Response) => void = () => {};
    fingirApi({
      // a API "demora": só responde quando a gente mandar
      'POST /api/auth/login': () => new Promise<Response>((r) => (responder = r)),
    });
    await renderizarApp('/entrar');
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('E-mail'), 'aluno@pulsefit.dev');
    await usuario.type(screen.getByLabelText('Senha'), 'pulsefit123');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('button', { name: 'Entrando...' })).toBeDisabled();
    responder(loginOk.clone());
  });

  it('quem JÁ está logado e abre /entrar vai direto para as aulas', async () => {
    fingirApi(sessaoDeAluno);
    const { router } = await renderizarApp('/entrar');

    await waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
  });
});
