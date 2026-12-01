import { createFileRoute } from '@tanstack/react-router';
import { EmConstrucao } from '../../componentes/EmConstrucao';

export const Route = createFileRoute('/_logado/aulas')({
  component: () => <EmConstrucao titulo="Aulas" />,
});
