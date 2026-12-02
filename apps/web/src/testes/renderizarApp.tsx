import { createMemoryHistory } from '@tanstack/react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { App, criarRouter } from '../App';
import { sessao } from '../api/sessao';
import { AuthProvider } from '../auth/AuthProvider';

type Resposta = Response | ((init: RequestInit) => Response | Promise<Response>);

/**
 * Finge ser a API. Recebe um "cardápio": "MÉTODO /caminho" → resposta.
 * Ex.: { 'POST /api/auth/login': Response.json({...}) }
 * Pedidos fora do cardápio respondem 404. Sem sessão, /api/auth/refresh responde 401.
 */
export function fingirApi(cardapio: Record<string, Resposta>) {
  const fetchFalso = vi.fn(async (url: string, init: RequestInit = {}) => {
    const chave = `${init.method ?? 'GET'} ${url}`;
    const resposta = cardapio[chave];
    if (resposta) return typeof resposta === 'function' ? resposta(init) : resposta.clone();
    if (chave === 'POST /api/auth/refresh') return new Response(null, { status: 401 });
    return Response.json({ message: `Sem resposta para ${chave}` }, { status: 404 });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return fetchFalso;
}

/**
 * Abre o app inteiro (com rotas, login e tudo) já num endereço.
 * Ex.: await renderizarApp('/aulas')
 */
export async function renderizarApp(caminho: string) {
  sessao.limpar();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = criarRouter(createMemoryHistory({ initialEntries: [caminho] }));

  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );

  // espera o "Carregando..." inicial (verificação da sessão) sumir
  await vi.waitFor(() => {
    if (screen.queryByText('Carregando...')) throw new Error('ainda carregando');
  });
  return { router };
}

/** Uma sessão de recepção já logada */
export const sessaoDeRecepcao = {
  'POST /api/auth/refresh': Response.json({
    accessToken: 'pulseira',
    usuario: {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'recepcao@pulsefit.dev',
      perfil: 'RECEPCAO',
    },
  }),
};

/**
 * Finge uma conexão SSE (lotação ao vivo). Devolve a resposta e uma função `enviar` para
 * mandar mensagens novas DEPOIS, como se alguém tivesse entrado ou saído.
 * Ex.: const { resposta, enviar } = fluxoSse({ lotacao: 5, ... }); ... enviar({ lotacao: 6, ... })
 */
export function fluxoSse(...iniciais: unknown[]) {
  const codificador = new TextEncoder();
  let controlador!: ReadableStreamDefaultController<Uint8Array>;
  const corpo = new ReadableStream<Uint8Array>({
    start(c) {
      controlador = c;
      for (const dados of iniciais)
        c.enqueue(codificador.encode(`data: ${JSON.stringify(dados)}\n\n`));
    },
  });
  return {
    resposta: new Response(corpo, { headers: { 'Content-Type': 'text/event-stream' } }),
    enviar: (dados: unknown) =>
      controlador.enqueue(codificador.encode(`data: ${JSON.stringify(dados)}\n\n`)),
  };
}

/** Uma sessão de admin já logado */
export const sessaoDeAdmin = {
  'POST /api/auth/refresh': Response.json({
    accessToken: 'pulseira',
    usuario: {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'admin@pulsefit.dev',
      perfil: 'ADMIN',
    },
  }),
};

/** Uma sessão de aluno já logado (o refresh devolve este usuário) */
export const sessaoDeAluno = {
  'POST /api/auth/refresh': Response.json({
    accessToken: 'pulseira',
    usuario: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'aluno@pulsefit.dev',
      perfil: 'ALUNO',
    },
  }),
};

/** Uma sessão de instrutor já logada */
export const sessaoDeInstrutor = {
  'POST /api/auth/refresh': Response.json({
    accessToken: 'pulseira',
    usuario: {
      id: '44444444-4444-4444-8444-444444444444',
      email: 'instrutor@pulsefit.dev',
      perfil: 'INSTRUTOR',
    },
  }),
};
