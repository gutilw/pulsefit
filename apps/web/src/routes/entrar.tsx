import { createFileRoute, redirect } from '@tanstack/react-router';
import { EmConstrucao } from '../componentes/EmConstrucao';

export const Route = createFileRoute('/entrar')({
  // Quem já está logado não precisa ver o login
  beforeLoad: ({ context }) => {
    if (context.auth.usuario) throw redirect({ to: '/aulas' });
  },
  component: TelaEntrar,
});

// 👇 Tarefa 27: a tela de login entra aqui
function TelaEntrar() {
  return <EmConstrucao titulo="Entrar" />;
}
