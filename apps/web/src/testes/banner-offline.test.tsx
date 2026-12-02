import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BannerOffline } from '../componentes/BannerOffline';

/** Finge a conexão do aparelho (navigator.onLine) */
function fingirConexao(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
}

/** Finge a internet caindo ou voltando: muda a conexão e dispara o evento que o navegador dispararia */
function mudarConexao(online: boolean) {
  act(() => {
    fingirConexao(online);
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('<BannerOffline />', () => {
  it('com internet: não mostra nada', () => {
    fingirConexao(true);
    const { container } = render(<BannerOffline />);
    expect(container).toBeEmptyDOMElement();
  });

  it('abriu o app já sem internet: avisa', () => {
    fingirConexao(false);
    render(<BannerOffline />);
    expect(screen.getByRole('status')).toHaveTextContent(/você está offline/i);
  });

  it('a internet cai e depois volta: o aviso aparece e some sozinho', () => {
    fingirConexao(true);
    render(<BannerOffline />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    mudarConexao(false);
    expect(screen.getByRole('status')).toHaveTextContent(/você está offline/i);

    mudarConexao(true);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
