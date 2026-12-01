import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ErroApi } from '../api/cliente';
import { useAuth } from '../auth/AuthProvider';
import { StatusServidor } from '../componentes/StatusServidor';

export const Route = createFileRoute('/entrar')({
  // Quem já está logado não precisa ver o login
  beforeLoad: ({ context }) => {
    if (context.auth.usuario) throw redirect({ to: '/aulas' });
  },
  component: TelaEntrar,
});

function TelaEntrar() {
  const { usuario, entrar } = useAuth();
  const navigate = useNavigate();

  // O que a tela "lembra" enquanto a pessoa usa
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Assim que alguém estiver logado, vai para as aulas
  useEffect(() => {
    if (usuario) void navigate({ to: '/aulas' });
  }, [usuario, navigate]);

  async function aoEnviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault(); // não deixa o navegador recarregar a página
    setErro(null);
    setEnviando(true);
    try {
      await entrar(email, senha);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível entrar. Tente de novo.');
      setEnviando(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-zinc-950 p-4 text-zinc-100">
      <div className="w-full max-w-sm">
        <p className="mb-8 text-center text-4xl font-bold">
          Pulse<span className="text-green-500">Fit</span>
        </p>

        <form
          onSubmit={aoEnviar}
          className="grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6"
        >
          <h1 className="text-xl font-semibold">Entrar</h1>

          <label className="grid gap-1 text-sm text-zinc-300">
            E-mail
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus-visible:outline-2 focus-visible:outline-green-500"
            />
          </label>

          <label className="grid gap-1 text-sm text-zinc-300">
            Senha
            <input
              type="password"
              required
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus-visible:outline-2 focus-visible:outline-green-500"
            />
          </label>

          {erro && (
            <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={enviando}
            className="rounded-lg bg-green-600 px-4 py-2 font-semibold text-white hover:bg-green-500 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-500"
          >
            {enviando ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <div className="mt-6 text-center text-sm">
          <StatusServidor />
        </div>
      </div>
    </main>
  );
}
