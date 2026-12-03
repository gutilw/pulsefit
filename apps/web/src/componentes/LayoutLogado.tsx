import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useAuth } from '../auth/AuthProvider';
import { useSincronizacaoAutomatica } from '../offline/sincronizacao';
import { IndicadorPendentes } from './IndicadorPendentes';

const ABAS_DO_ALUNO = [
  { para: '/aulas', rotulo: 'Aulas', icone: '📅' },
  { para: '/reservas', rotulo: 'Reservas', icone: '🎟️' },
  { para: '/treino', rotulo: 'Treino', icone: '🏋️' },
  { para: '/meu-qr', rotulo: 'Meu QR', icone: '🔳' },
  { para: '/plano', rotulo: 'Plano', icone: '💳' },
] as const;

const ABAS_DO_ADMIN = [
  { para: '/aulas', rotulo: 'Aulas', icone: '📅' },
  { para: '/recepcao', rotulo: 'Recepção', icone: '🚪' },
  { para: '/gerenciar', rotulo: 'Gerenciar', icone: '🛠️' },
  { para: '/relatorios', rotulo: 'Relatórios', icone: '📊' },
  { para: '/cadastros', rotulo: 'Cadastros', icone: '🗂️' },
] as const;

const ABAS_DA_RECEPCAO = [
  { para: '/recepcao', rotulo: 'Recepção', icone: '🚪' },
  { para: '/aulas', rotulo: 'Aulas', icone: '📅' },
  { para: '/novo-aluno', rotulo: 'Novo aluno', icone: '➕' },
] as const;

// Quem sobra aqui é o INSTRUTOR
const ABAS_DA_EQUIPE = [
  { para: '/aulas', rotulo: 'Aulas', icone: '📅' },
  { para: '/turmas', rotulo: 'Turmas', icone: '👥' },
  { para: '/fichas', rotulo: 'Fichas', icone: '📋' },
] as const;
/**
 * Moldura das telas de quem está logado:
 * cabeçalho no topo, a tela no meio e a barra de abas embaixo (jeito de app de celular).
 */
export function LayoutLogado() {
  const { usuario, sair } = useAuth();
  const navigate = useNavigate();
  const abas =
    usuario?.perfil === 'ALUNO'
      ? ABAS_DO_ALUNO
      : usuario?.perfil === 'ADMIN'
        ? ABAS_DO_ADMIN
        : usuario?.perfil === 'RECEPCAO'
          ? ABAS_DA_RECEPCAO
          : ABAS_DA_EQUIPE;

  // Treinos feitos offline: envia sozinho quando a internet voltar (só aluno treina)
  useSincronizacaoAutomatica(usuario?.perfil === 'ALUNO' ? usuario.id : null);

  async function aoSair() {
    await sair();
    await navigate({ to: '/entrar' });
  }

  return (
    <div className="min-h-dvh bg-zinc-950 pb-20 text-zinc-100">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/90 px-4 py-3 backdrop-blur">
        <span className="text-lg font-bold">
          Pulse<span className="text-green-500">Fit</span>
        </span>
        <div className="flex items-center gap-1">
          <Link
            to="/unidades"
            className="rounded-md px-3 py-1 text-sm text-zinc-300 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-green-500"
          >
            📍 Unidades
          </Link>
          <button
            type="button"
            onClick={aoSair}
            className="rounded-md px-3 py-1 text-sm text-zinc-300 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-green-500"
          >
            Sair
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl">
        {/* Só aluno registra treino, então só ele tem fila */}
        {usuario?.perfil === 'ALUNO' && <IndicadorPendentes usuarioId={usuario.id} />}
        <Outlet />
      </main>

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 border-t border-zinc-800 bg-zinc-950"
      >
        <ul className="mx-auto flex max-w-2xl justify-around">
          {abas.map((aba) => (
            <li key={aba.para}>
              <Link
                to={aba.para}
                className="flex flex-col items-center gap-0.5 px-4 py-2 text-xs text-zinc-400 focus-visible:outline-2 focus-visible:outline-green-500"
                activeProps={{ className: 'text-green-400', 'aria-current': 'page' }}
              >
                <span aria-hidden="true" className="text-xl">
                  {aba.icone}
                </span>
                {aba.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
