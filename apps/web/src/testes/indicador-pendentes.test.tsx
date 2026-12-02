import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { IndicadorPendentes } from '../componentes/IndicadorPendentes';
import { banco, type TreinoNaFila } from '../offline/banco';

const ANA = '11111111-1111-4111-8111-111111111111';
const BETO = '22222222-2222-4222-8222-222222222222';

let contador = 0;
/** Coloca um treino direto na fila do aparelho */
async function naFila(
  usuarioId: string,
  status: TreinoNaFila['status'] = 'PENDENTE',
  motivo: string | null = null,
) {
  contador++;
  const clientId = `00000000-0000-4000-8000-${String(contador).padStart(12, '0')}`;
  await banco.fila.put({
    clientId,
    usuarioId,
    status,
    motivo,
    guardadoEm: new Date().toISOString(),
    execucao: {
      clientId,
      versaoId: '99999999-9999-4999-8999-999999999999',
      feitoEm: new Date().toISOString(),
      series: [],
    },
  });
  return clientId;
}

beforeEach(async () => {
  await banco.fila.clear();
});

describe('<IndicadorPendentes />', () => {
  it('fila vazia: não mostra nada', async () => {
    const { container } = render(<IndicadorPendentes usuarioId={ANA} />);
    // espera o IndexedDB responder e confere que continua vazio
    await new Promise((r) => setTimeout(r, 50));
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra quantos treinos estão esperando internet (plural e singular)', async () => {
    await naFila(ANA);
    await naFila(ANA);
    const { unmount } = render(<IndicadorPendentes usuarioId={ANA} />);
    expect(await screen.findByRole('status')).toHaveTextContent('2 treinos esperando internet');
    unmount();

    await banco.fila.clear();
    await naFila(ANA);
    render(<IndicadorPendentes usuarioId={ANA} />);
    expect(await screen.findByRole('status')).toHaveTextContent('1 treino esperando internet');
  });

  it('some sozinho quando a fila esvazia (o treino foi enviado)', async () => {
    const clientId = await naFila(ANA);
    render(<IndicadorPendentes usuarioId={ANA} />);
    expect(await screen.findByRole('status')).toBeInTheDocument();

    await banco.fila.delete(clientId);

    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('treino recusado: avisa com o motivo e "Entendi" tira o aviso', async () => {
    const clientId = await naFila(ANA, 'REJEITADA', 'Ficha não encontrada');
    render(<IndicadorPendentes usuarioId={ANA} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Ficha não encontrada');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Entendi' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(await banco.fila.get(clientId)).toBeUndefined();
  });

  it('não mostra os treinos de outra pessoa', async () => {
    await naFila(BETO);
    await naFila(ANA);
    render(<IndicadorPendentes usuarioId={ANA} />);
    expect(await screen.findByRole('status')).toHaveTextContent('1 treino esperando internet');
  });
});
