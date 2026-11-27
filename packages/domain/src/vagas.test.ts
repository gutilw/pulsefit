import { describe, expect, it } from 'vitest';
import { aulaLotada, vagasRestantes } from './vagas.ts';

describe('vagasRestantes', () => {
  it('desconta as reservas da capacidade', () => {
    expect(vagasRestantes(20, 5)).toBe(15);
  });

  it('nunca fica negativo', () => {
    expect(vagasRestantes(10, 12)).toBe(0);
  });

  it('recusa valores inválidos', () => {
    expect(() => vagasRestantes(-1, 0)).toThrow(RangeError);
    expect(() => vagasRestantes(10, 1.5)).toThrow(RangeError);
  });
});

describe('aulaLotada', () => {
  it('é true quando não sobra vaga', () => {
    expect(aulaLotada(10, 10)).toBe(true);
    expect(aulaLotada(10, 9)).toBe(false);
  });
});
