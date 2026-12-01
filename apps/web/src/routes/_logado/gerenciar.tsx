import { createFileRoute, redirect } from '@tanstack/react-router';
import { EmConstrucao } from '../../componentes/EmConstrucao';

export const Route = createFileRoute('/_logado/gerenciar')({
  // Só o ADMIN entra aqui. (Esconder a aba não basta: alguém poderia digitar o endereço.
  // E mesmo assim, quem protege de verdade é a API, com as placas @Perfis.)
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'ADMIN') throw redirect({ to: '/aulas' });
  },
  component: TelaGerenciar,
});

// 👇 Tarefa 31: o formulário de criar aulas entra aqui
function TelaGerenciar() {
  return <EmConstrucao titulo="Gerenciar aulas" />;
}
