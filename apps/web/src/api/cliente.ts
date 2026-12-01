import type { LoginResposta } from '@pulsefit/contracts';
import { sessao } from './sessao';

/** Erro vindo da API, com o código HTTP e a mensagem para mostrar na tela */
export class ErroApi extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Erros por campo, quando o porteiro (Zod) recusa um formulário */
    readonly erros: Record<string, string[] | undefined> = {},
  ) {
    super(message);
    this.name = 'ErroApi';
  }
}

interface Opcoes {
  metodo?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  corpo?: unknown;
}

let renovacaoEmAndamento: Promise<LoginResposta | null> | null = null;

/**
 * Pede uma pulseira de acesso nova usando o cookie de renovação.
 * Se várias telas pedirem ao mesmo tempo, faz UMA renovação só e todas esperam por ela.
 * Devolve null se não houver sessão (precisa fazer login).
 */
export function renovarSessao(): Promise<LoginResposta | null> {
  renovacaoEmAndamento ??= (async () => {
    try {
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
      if (!res.ok) {
        sessao.limpar();
        return null;
      }
      const dados = (await res.json()) as LoginResposta;
      sessao.definirToken(dados.accessToken);
      return dados;
    } catch {
      sessao.limpar();
      return null;
    } finally {
      renovacaoEmAndamento = null;
    }
  })();
  return renovacaoEmAndamento;
}

async function requisitar(caminho: string, opcoes: Opcoes) {
  const token = sessao.pegarToken();
  return fetch(`/api${caminho}`, {
    method: opcoes.metodo ?? 'GET',
    credentials: 'same-origin',
    headers: {
      ...(opcoes.corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : null,
  });
}

/**
 * O "MENSAGEIRO" do app: conversa com a API.
 * - coloca a pulseira de acesso em todo pedido
 * - se a pulseira venceu (401), renova sozinho e tenta de novo UMA vez
 * - se der erro, lança um ErroApi com a mensagem da API
 *
 * Uso:  const aulas = await api<AulaNaGrade[]>('/aulas');
 *       await api('/aulas/123/reservas', { metodo: 'POST' });
 */
export async function api<T = unknown>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  let res = await requisitar(caminho, opcoes);

  const podeRenovar = res.status === 401 && !caminho.startsWith('/auth/');
  if (podeRenovar && (await renovarSessao())) {
    res = await requisitar(caminho, opcoes);
  }

  if (!res.ok) {
    const corpo = (await res.json().catch(() => ({}))) as {
      message?: string | string[];
      erros?: Record<string, string[]>;
    };
    const mensagem = Array.isArray(corpo.message) ? corpo.message.join(', ') : corpo.message;
    throw new ErroApi(res.status, mensagem ?? 'Algo deu errado. Tente de novo.', corpo.erros);
  }

  if (res.status === 204) return undefined as T;
  // Resposta vazia (ex.: a API devolveu null) vira null
  const texto = await res.text();
  return (texto ? JSON.parse(texto) : null) as T;
}
