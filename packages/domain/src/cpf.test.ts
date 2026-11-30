import { describe, expect, it } from 'vitest';
import { cpfValido, somenteDigitos } from './cpf.ts';

describe('somenteDigitos', () => {
  it('tira pontos e traço', () => {
    expect(somenteDigitos('529.982.247-25')).toBe('52998224725');
  });
});

describe('cpfValido', () => {
  it.each(['529.982.247-25', '52998224725', '111.444.777-35'])('aceita %s', (cpf) => {
    expect(cpfValido(cpf)).toBe(true);
  });

  it.each([
    ['dígito verificador errado', '529.982.247-24'],
    ['todos iguais', '111.111.111-11'],
    ['curto demais', '123.456.789'],
    ['com letras', 'abc.def.ghi-jk'],
    ['vazio', ''],
  ])('recusa %s', (_, cpf) => {
    expect(cpfValido(cpf)).toBe(false);
  });
});
