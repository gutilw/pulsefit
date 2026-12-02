import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AvisoNovaVersao } from '../componentes/AvisoNovaVersao';

// Finge o registrador do Service Worker (no teste não há Service Worker de verdade)
const sw = vi.hoisted(() => ({
  temVersaoNova: false,
  setTemVersaoNova: vi.fn(),
  updateServiceWorker: vi.fn(),
}));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.temVersaoNova, sw.setTemVersaoNova],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: sw.updateServiceWorker,
  }),
}));

beforeEach(() => {
  sw.temVersaoNova = false;
  sw.setTemVersaoNova.mockReset();
  sw.updateServiceWorker.mockReset();
});

describe('<AvisoNovaVersao />', () => {
  it('sem versão nova: não mostra nada', () => {
    const { container } = render(<AvisoNovaVersao />);
    expect(container).toBeEmptyDOMElement();
  });

  it('com versão nova: avisa e atualiza só quando a pessoa pedir', async () => {
    sw.temVersaoNova = true;
    render(<AvisoNovaVersao />);

    expect(screen.getByRole('status')).toHaveTextContent('Nova versão do PulseFit disponível');
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Atualizar' }));
    expect(sw.updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('"Depois" esconde o aviso sem atualizar', async () => {
    sw.temVersaoNova = true;
    render(<AvisoNovaVersao />);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Depois' }));
    expect(sw.setTemVersaoNova).toHaveBeenCalledWith(false);
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });
});
