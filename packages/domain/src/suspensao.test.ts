import { describe, expect, it } from 'vitest';
import { DIAS_ATE_SUSPENDER, dataLimiteParaSuspensao, deveSuspender } from './suspensao.ts';

describe('suspensão por inadimplência', () => {
  it('a tolerância do desafio é de 10 dias', () => {
    expect(DIAS_ATE_SUSPENDER).toBe(10);
  });

  describe('deveSuspender(vencimento, hoje)', () => {
    it.each([
      ['2026-12-10', '2026-12-10', false], // vence hoje
      ['2026-12-10', '2026-12-15', false], // 5 dias de atraso
      ['2026-12-10', '2026-12-20', false], // 10 dias: ainda NÃO ("mais de 10")
      ['2026-12-10', '2026-12-21', true], // 11 dias: suspende
      ['2026-12-10', '2027-01-30', true], // muito atrasado
      ['2026-12-25', '2026-12-10', false], // nem venceu ainda
    ])('vencimento %s, hoje %s → %s', (vencimento, hoje, esperado) => {
      expect(deveSuspender(vencimento, hoje)).toBe(esperado);
    });
  });

  describe('dataLimiteParaSuspensao(hoje)', () => {
    // Quem venceu ANTES desta data está há mais de 10 dias atrasado.
    // O robô usa isso para buscar no banco: "vencimento < data limite".
    it.each([
      ['2026-12-21', '2026-12-11'],
      ['2027-01-05', '2026-12-26'], // atravessa o ano
    ])('hoje %s → suspende quem venceu antes de %s', (hoje, limite) => {
      expect(dataLimiteParaSuspensao(hoje)).toBe(limite);
    });

    it('combina com deveSuspender: 1 dia antes do limite suspende, no limite não', () => {
      const hoje = '2026-12-21';
      const limite = dataLimiteParaSuspensao(hoje); // 2026-12-11
      expect(deveSuspender('2026-12-10', hoje)).toBe(true); // antes do limite
      expect(deveSuspender(limite, hoje)).toBe(false); // exatamente no limite
    });
  });
});
