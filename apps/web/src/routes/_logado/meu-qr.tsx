import { createFileRoute, redirect } from '@tanstack/react-router';
import { EmConstrucao } from '../../componentes/EmConstrucao';

export const Route = createFileRoute('/_logado/meu-qr')({
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'ALUNO') throw redirect({ to: '/aulas' });
  },
  component: TelaMeuQr,
});

// 👇 Tarefa 35: a tela do QR do aluno entra aqui
function TelaMeuQr() {
  return <EmConstrucao titulo="Meu QR" />;
}
