import { describe, expect, it } from 'vitest';
import { diasEntre, hojeEmBrasilia, idadeEm, somarDias } from './datas.ts';

describe('diasEntre', () => {
  it.each([
    ['2026-12-10', '2026-12-15', 5],
    ['2026-12-10', '2026-12-10', 0],
    ['2026-12-10', '2026-12-08', -2],
    ['2026-12-28', '2027-01-04', 7], // virada de ano
    ['2028-02-28', '2028-03-01', 2], // ano bissexto
  ])('de %s até %s = %i dias', (de, ate, esperado) => {
    expect(diasEntre(de, ate)).toBe(esperado);
  });

  it('recusa data em formato errado', () => {
    expect(() => diasEntre('10/12/2026', '2026-12-15')).toThrow(RangeError);
  });
});

describe('somarDias', () => {
  it('atravessa o mês e o ano', () => {
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02');
  });
});

describe('idadeEm', () => {
  it.each([
    ['2010-06-15', '2026-06-14', 15], // véspera do aniversário
    ['2010-06-15', '2026-06-15', 16], // no dia do aniversário
    ['1995-04-12', '2026-11-30', 31],
  ])('nascido em %s, em %s tem %i anos', (nasc, data, idade) => {
    expect(idadeEm(nasc, data)).toBe(idade);
  });
});

describe('hojeEmBrasilia', () => {
  it('às 23h de Brasília (2h UTC do dia seguinte) ainda é o mesmo dia no Brasil', () => {
    expect(hojeEmBrasilia(new Date('2026-12-11T02:00:00Z'))).toBe('2026-12-10');
  });
});
