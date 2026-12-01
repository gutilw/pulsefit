import { createFileRoute, redirect } from '@tanstack/react-router';
import { EmConstrucao } from '../../componentes/EmConstrucao';

export const Route = createFileRoute('/_logado/recepcao')({
  beforeLoad: ({ context }) => {
    const perfil = context.auth.usuario?.perfil;
    if (perfil !== 'RECEPCAO' && perfil !== 'ADMIN') throw redirect({ to: '/aulas' });
  },
  component: TelaRecepcao,
});

// 👇 Tarefa 36: a tela da recepção entra aqui
function TelaRecepcao() {
  return <EmConstrucao titulo="Recepção" />;
}
