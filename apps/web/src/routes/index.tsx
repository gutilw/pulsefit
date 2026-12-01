import { createFileRoute, redirect } from '@tanstack/react-router';

// "/" não tem tela própria: manda para as aulas (se logado) ou para o login
export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    throw redirect({ to: context.auth.usuario ? '/aulas' : '/entrar' });
  },
});
