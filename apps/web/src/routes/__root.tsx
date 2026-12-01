import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router';
import type { Auth } from '../auth/AuthProvider';

/** O que toda tela recebe do app (ex.: quem está logado) */
export interface ContextoDoApp {
  auth: Auth;
}

export const Route = createRootRouteWithContext<ContextoDoApp>()({
  component: () => <Outlet />,
  notFoundComponent: () => (
    <main className="min-h-dvh grid place-items-center gap-4 bg-zinc-950 p-4 text-center text-zinc-100">
      <div>
        <p className="text-5xl font-bold">404</p>
        <p className="mt-2 text-zinc-400">Página não encontrada.</p>
        <Link to="/" className="mt-6 inline-block text-green-400 underline">
          Voltar para o início
        </Link>
      </div>
    </main>
  ),
});
