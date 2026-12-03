import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GraficoDeBarras } from '../componentes/graficos/GraficoDeBarras';
import { GraficoDeLinha } from '../componentes/graficos/GraficoDeLinha';
import { MapaDeCalor } from '../componentes/graficos/MapaDeCalor';

describe('<MapaDeCalor />', () => {
  it('é uma tabela dia × hora com as contagens (e zero onde não houve entrada)', () => {
    render(
      <MapaDeCalor
        titulo="Entradas por dia e hora"
        deHora={6}
        ateHora={8}
        celulas={[
          { diaDaSemana: 1, hora: 7, checkins: 12 },
          { diaDaSemana: 7, hora: 8, checkins: 3 },
        ]}
      />,
    );

    const tabela = screen.getByRole('table', { name: 'Entradas por dia e hora' });
    expect(
      within(tabela)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual(['Hora', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
    expect(
      within(tabela)
        .getAllByRole('rowheader')
        .map((c) => c.textContent),
    ).toEqual(['6h', '7h', '8h']);
    expect(screen.getByTitle('Seg, 7h: 12 entradas')).toHaveTextContent('12');
    expect(screen.getByTitle('Dom, 8h: 3 entradas')).toHaveTextContent('3');
    expect(screen.getByTitle('Ter, 6h: 0 entradas')).toBeInTheDocument();
  });
});

describe('<GraficoDeBarras />', () => {
  it('lista rótulo e valor formatado; a barra é proporcional ao maior', () => {
    render(
      <GraficoDeBarras
        titulo="Ocupação"
        formatar={(v) => `${Math.round(v * 100)}%`}
        maximo={1}
        barras={[
          { rotulo: 'Spinning', valor: 0.86, detalhe: '3 na fila' },
          { rotulo: 'Yoga', valor: 0.5 },
        ]}
      />,
    );

    const itens = screen.getAllByRole('listitem');
    expect(itens[0]).toHaveTextContent('Spinning86%3 na fila');
    expect(itens[1]).toHaveTextContent('Yoga50%');
    expect(itens[1]!.querySelector('[style]')).toHaveStyle({ width: '50%' });
  });

  it('sem dados: avisa', () => {
    render(<GraficoDeBarras titulo="Ocupação" barras={[]} />);
    expect(screen.getByText('Sem dados no período.')).toBeInTheDocument();
  });
});

describe('<GraficoDeLinha />', () => {
  const pontos = [
    { rotulo: '01/11', valor: 40, detalhe: '10 repetições' },
    { rotulo: '05/11', valor: 42.5, detalhe: '8 repetições' },
    { rotulo: '09/11', valor: 45, detalhe: '6 repetições' },
  ];

  it('mostra a variação do primeiro para o último ponto', () => {
    render(<GraficoDeLinha titulo="Supino" unidade="kg" pontos={pontos} />);
    expect(screen.getByText(/▲ 5 kg/)).toBeInTheDocument();
  });

  it('para leitores de tela, os mesmos números numa tabela', () => {
    render(<GraficoDeLinha titulo="Supino" unidade="kg" pontos={pontos} />);
    const tabela = screen.getByRole('table', { name: 'Supino' });
    const linhas = within(tabela).getAllByRole('row').slice(1);
    expect(linhas.map((l) => l.textContent)).toEqual([
      '01/114010 repetições',
      '05/1142,58 repetições',
      '09/11456 repetições',
    ]);
  });

  it('sem pontos: avisa em vez de desenhar', () => {
    render(<GraficoDeLinha titulo="Supino" unidade="kg" pontos={[]} />);
    expect(screen.getByText(/Ainda não há treinos/)).toBeInTheDocument();
  });
});
