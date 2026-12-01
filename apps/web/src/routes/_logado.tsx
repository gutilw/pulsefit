import { createFileRoute, redirect } from '@tanstack/react-router';
import { LayoutLogado } from '../componentes/LayoutLogado';

/**
 * "Portão" das telas de quem está logado. O "_" no nome quer dizer que ele não aparece
 * no endereço: /aulas continua sendo /aulas, mas passa por aqui antes.
 */
export const Route = createFileRoute('/_logado')({
  beforeLoad: ({ context }) => {
    if (!context.auth.usuario) throw redirect({ to: '/entrar' });
  },
  component: LayoutLogado,
});
