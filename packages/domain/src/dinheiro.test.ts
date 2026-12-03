import { describe, expect, it } from 'vitest';
import { formatarReais, porcento, reaisParaCentavos } from './dinheiro.ts';

describe('porcento', () => {
  it.each([
    [14990, 15, 2249], // 22,485 → 22,49 (meio para cima)
    [12741, 5, 637], // 6,3705 → 6,37
    [14990, 2, 300], // 2,998 → 3,00
    [14990, 0.165, 25], // juros de 5 dias: 0,247 → 0,25
    [9990, 5, 500], // 4,995 → 5,00 (meio para cima)
    [12990, 8, 1039], // 10,392 → 10,39
    [10000, 0, 0],
    [0, 15, 0],
  ])('%i centavos × %f%% = %i', (valor, pct, esperado) => {
    expect(porcento(valor, pct)).toBe(esperado);
  });

  it('recusa valor quebrado ou negativo', () => {
    expect(() => porcento(99.9, 5)).toThrow(RangeError);
    expect(() => porcento(-1, 5)).toThrow(RangeError);
  });
});

describe('formatarReais', () => {
  it('mostra no formato brasileiro', () => {
    expect(formatarReais(12104).replace(/\s/g, ' ')).toBe('R$ 121,04');
  });
});

describe('reaisParaCentavos', () => {
  it.each([
    ['149,90', 14990],
    ['149,9', 14990],
    ['99', 9900],
    ['1.299,90', 129990],
    ['R$ 0,50', 50],
    [' 12,05 ', 1205],
  ])('"%s" → %i centavos', (texto, esperado) => {
    expect(reaisParaCentavos(texto)).toBe(esperado);
  });

  it.each(['', 'abc', '12,345', '12.5', '-10', '1,2,3'])('"%s" não é um valor válido', (texto) => {
    expect(reaisParaCentavos(texto)).toBeNull();
  });
});
