import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { useAuth } from './auth/AuthProvider';
// routeTree.gen.ts é GERADO automaticamente a partir dos arquivos da pasta routes/
import { routeTree } from './routeTree.gen';

/** Cria o "mapa de navegação" do app. Nos testes, a gente passa um histórico de mentira. */
export function criarRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { auth: undefined! }, // preenchido no <App>, com quem está logado
    defaultPreload: 'intent',
    ...(history ? { history } : {}),
  });
}

const routerDoApp = criarRouter();

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof criarRouter>;
  }
}

export function App({ router = routerDoApp }: { router?: ReturnType<typeof criarRouter> }) {
  const auth = useAuth();
  return <RouterProvider router={router} context={{ auth }} />;
}
