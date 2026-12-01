import { describe, expect, it } from 'vitest';
import {
  agruparPorDia,
  formatarDataDoBanco,
  formatarDia,
  formatarHora,
  formatarVagas,
} from './formatar';

// 01/12/2026 às 10h em Brasília
const agora = new Date('2026-12-01T10:00:00-03:00');

describe('formatarHora', () => {
  it('mostra no horário de Brasília', () => {
    expect(formatarHora('2026-12-03T22:00:00.000Z')).toBe('19:00');
  });
});

describe('formatarDia', () => {
  it.each([
    ['2026-12-01T19:00:00-03:00', 'Hoje'],
    ['2026-12-02T07:00:00-03:00', 'Amanhã'],
    ['2026-12-03T19:00:00-03:00', 'qui., 03/12'],
    ['2026-12-01T23:30:00-03:00', 'Hoje'], // 23h30 em Brasília já é dia 2 em UTC, mas aqui ainda é hoje
  ])('%s → %s', (iso, esperado) => {
    expect(formatarDia(iso, agora)).toBe(esperado);
  });
});

describe('agruparPorDia', () => {
  it('junta as aulas do mesmo dia, mantendo a ordem', () => {
    const aulas = [
      { id: 'a', inicio: '2026-12-01T07:00:00-03:00' },
      { id: 'b', inicio: '2026-12-01T19:00:00-03:00' },
      { id: 'c', inicio: '2026-12-02T07:00:00-03:00' },
    ];
    expect(agruparPorDia(aulas)).toEqual([
      { dia: '2026-12-01', itens: [aulas[0], aulas[1]] },
      { dia: '2026-12-02', itens: [aulas[2]] },
    ]);
  });
});

describe('formatarDataDoBanco', () => {
  it('mostra o dia certo, sem "voltar" um dia por causa do fuso', () => {
    expect(formatarDataDoBanco('2026-12-10T00:00:00.000Z')).toBe('10/12/2026');
  });
});

describe('formatarVagas', () => {
  it.each([
    [0, 'Lotada'],
    [1, '1 vaga'],
    [12, '12 vagas'],
  ])('%i → %s', (n, texto) => {
    expect(formatarVagas(n)).toBe(texto);
  });
});
