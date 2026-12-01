import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ErroApi, renovarSessao } from './cliente';
import { sessao } from './sessao';

const usuario = { id: '1', email: 'ana@pulsefit.dev', perfil: 'ALUNO' };

/** Finge ser a API: cada chamada ao fetch devolve a próxima resposta da lista */
function fingirApi(...respostas: Response[]) {
  const fetchFalso = vi.fn<typeof fetch>();
  for (const r of respostas) fetchFalso.mockResolvedValueOnce(r);
  vi.stubGlobal('fetch', fetchFalso);
  return fetchFalso;
}

const cabecalhos = (chamada: unknown[]) =>
  (chamada[1] as RequestInit).headers as Record<string, string>;

beforeEach(() => sessao.limpar());
afterEach(() => vi.unstubAllGlobals());

describe('api()', () => {
  it('chama /api + caminho e devolve o JSON', async () => {
    const fetchFalso = fingirApi(Response.json([{ id: 'a' }]));

    expect(await api('/aulas')).toEqual([{ id: 'a' }]);
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/aulas');
  });

  it('coloca a pulseira de acesso no pedido', async () => {
    sessao.definirToken('pulseira-1');
    const fetchFalso = fingirApi(Response.json({}));

    await api('/aulas');
    expect(cabecalhos(fetchFalso.mock.calls[0]!).Authorization).toBe('Bearer pulseira-1');
  });

  it('envia o corpo como JSON', async () => {
    const fetchFalso = fingirApi(Response.json({}));

    await api('/x', { metodo: 'POST', corpo: { a: 1 } });
    const init = fetchFalso.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(cabecalhos(fetchFalso.mock.calls[0]!)['Content-Type']).toBe('application/json');
  });

  it('🔄 pulseira vencida (401): renova sozinho e repete o pedido', async () => {
    sessao.definirToken('pulseira-velha');
    const fetchFalso = fingirApi(
      new Response(null, { status: 401 }), // 1. /aulas → vencida
      Response.json({ accessToken: 'pulseira-nova', usuario }), // 2. /auth/refresh
      Response.json(['ok']), // 3. /aulas de novo
    );

    expect(await api('/aulas')).toEqual(['ok']);
    expect(fetchFalso.mock.calls[1]?.[0]).toBe('/api/auth/refresh');
    expect(cabecalhos(fetchFalso.mock.calls[2]!).Authorization).toBe('Bearer pulseira-nova');
    expect(sessao.pegarToken()).toBe('pulseira-nova');
  });

  it('se não der para renovar, lança o erro 401 e esquece a pulseira', async () => {
    sessao.definirToken('pulseira-velha');
    fingirApi(
      Response.json({ message: 'Faça login para continuar' }, { status: 401 }),
      new Response(null, { status: 401 }), // refresh também falha
    );

    await expect(api('/aulas')).rejects.toMatchObject({ status: 401 });
    expect(sessao.pegarToken()).toBeNull();
  });

  it('erro da API vira ErroApi com a mensagem e os erros por campo', async () => {
    fingirApi(
      Response.json(
        { message: 'Dados inválidos', erros: { email: ['E-mail inválido'] } },
        { status: 400 },
      ),
    );

    const erro = (await api('/auth/login', { metodo: 'POST', corpo: {} }).catch(
      (e: unknown) => e,
    )) as ErroApi;
    expect(erro).toBeInstanceOf(ErroApi);
    expect(erro).toMatchObject({ status: 400, message: 'Dados inválidos' });
    expect(erro.erros.email).toEqual(['E-mail inválido']);
  });

  it('204 (sem conteúdo) devolve undefined', async () => {
    fingirApi(new Response(null, { status: 204 }));
    expect(await api('/auth/logout', { metodo: 'POST' })).toBeUndefined();
  });
});

describe('renovarSessao()', () => {
  it('várias telas pedindo ao mesmo tempo: renova UMA vez só', async () => {
    const fetchFalso = fingirApi(Response.json({ accessToken: 'p', usuario }));

    const [a, b, c] = await Promise.all([renovarSessao(), renovarSessao(), renovarSessao()]);

    expect(fetchFalso).toHaveBeenCalledTimes(1);
    expect(a?.usuario).toEqual(usuario);
    expect(b).toBe(a);
    expect(c).toBe(a);
  });
});
