import { describe, expect, it } from 'vitest';
import { calcularMensalidade, type EntradaMensalidade } from './mensalidade.ts';

/** Mensalidade do plano anual de R$ 149,90, vencendo em 10/12/2026 */
const anual: EntradaMensalidade = {
  valorOriginalCentavos: 14990,
  duracaoMeses: 12,
  formaPagamento: 'PIX',
  vencimento: '2026-12-10',
  dataPagamento: '2026-12-10',
};

describe('calcularMensalidade', () => {
  describe('📘 exemplos do próprio desafio', () => {
    it('PIX pago até o vencimento: R$ 121,04', () => {
      expect(calcularMensalidade(anual)).toEqual({
        valorOriginalCentavos: 14990,
        descontoCentavos: 2886, // 22,49 (15% anual) + 6,37 (5% PIX)
        multaCentavos: 0,
        jurosCentavos: 0,
        totalCentavos: 12104,
        diasAtraso: 0,
      });
    });

    it('Boleto pago com 5 dias de atraso: R$ 153,15', () => {
      expect(
        calcularMensalidade({ ...anual, formaPagamento: 'BOLETO', dataPagamento: '2026-12-15' }),
      ).toEqual({
        valorOriginalCentavos: 14990,
        descontoCentavos: 0, // descontos perdidos
        multaCentavos: 300, // 2% = 2,998 → 3,00
        jurosCentavos: 25, // 0,033% × 5 dias = 0,247 → 0,25
        totalCentavos: 15315,
        diasAtraso: 5,
      });
    });
  });

  describe('em dia', () => {
    it('plano mensal no boleto: sem desconto nenhum', () => {
      const r = calcularMensalidade({
        ...anual,
        valorOriginalCentavos: 9990,
        duracaoMeses: 1,
        formaPagamento: 'BOLETO',
      });
      expect(r.totalCentavos).toBe(9990);
      expect(r.descontoCentavos).toBe(0);
    });

    it('plano semestral no cartão: só os 8% do plano', () => {
      const r = calcularMensalidade({
        ...anual,
        valorOriginalCentavos: 12990,
        duracaoMeses: 6,
        formaPagamento: 'CARTAO',
      });
      expect(r.descontoCentavos).toBe(1039); // 8% de 129,90 = 10,392 → 10,39
      expect(r.totalCentavos).toBe(11951);
    });

    it('plano mensal no PIX: só os 5% do PIX, arredondando meio para cima', () => {
      const r = calcularMensalidade({ ...anual, valorOriginalCentavos: 9990, duracaoMeses: 1 });
      expect(r.descontoCentavos).toBe(500); // 5% de 99,90 = 4,995 → 5,00
      expect(r.totalCentavos).toBe(9490);
    });

    it('plano semestral no PIX: os 5% são sobre o valor JÁ descontado', () => {
      const r = calcularMensalidade({ ...anual, valorOriginalCentavos: 12990, duracaoMeses: 6 });
      // 129,90 − 10,39 = 119,51 → 5% = 5,9755 → 5,98 → total 113,53
      expect(r.descontoCentavos).toBe(1039 + 598);
      expect(r.totalCentavos).toBe(11353);
    });

    it('pagar ANTES do vencimento também conta como em dia', () => {
      const r = calcularMensalidade({ ...anual, dataPagamento: '2026-12-01' });
      expect(r.totalCentavos).toBe(12104);
      expect(r.diasAtraso).toBe(0);
    });
  });

  describe('atrasado', () => {
    it('PIX com 1 dia de atraso: perde TODOS os descontos, paga multa e juros', () => {
      const r = calcularMensalidade({ ...anual, dataPagamento: '2026-12-11' });
      expect(r).toMatchObject({
        descontoCentavos: 0,
        multaCentavos: 300,
        jurosCentavos: 5, // 0,033% de 149,90 = 0,0494 → 0,05
        totalCentavos: 15295,
        diasAtraso: 1,
      });
    });

    it('10 dias de atraso', () => {
      const r = calcularMensalidade({
        ...anual,
        formaPagamento: 'BOLETO',
        dataPagamento: '2026-12-20',
      });
      expect(r.jurosCentavos).toBe(49); // 0,33% de 149,90 = 0,4947 → 0,49
      expect(r.totalCentavos).toBe(15339);
    });

    it('multa e juros são sobre o valor ORIGINAL, mesmo em plano com desconto', () => {
      const r = calcularMensalidade({
        ...anual,
        valorOriginalCentavos: 12990,
        duracaoMeses: 6,
        formaPagamento: 'BOLETO',
        dataPagamento: '2026-12-15',
      });
      expect(r.multaCentavos).toBe(260); // 2% de 129,90 = 2,598 → 2,60
      expect(r.jurosCentavos).toBe(21); // 0,165% de 129,90 = 0,2143 → 0,21
      expect(r.totalCentavos).toBe(12990 + 260 + 21);
    });
  });
});
