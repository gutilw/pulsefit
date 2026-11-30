import { describe, expect, it } from 'vitest';
import { gerarCronograma } from './cronograma.ts';

describe('gerarCronograma', () => {
  it('plano mensal, primeira assinatura: taxa de matrícula + 1 mensalidade', () => {
    expect(
      gerarCronograma({
        inicio: '2026-12-10',
        duracaoMeses: 1,
        valorMensalCentavos: 9990,
        taxaMatriculaCentavos: 9990,
      }),
    ).toEqual({
      fim: '2027-01-09',
      parcelas: [
        { vencimento: '2026-12-10', valorOriginalCentavos: 9990, taxaMatricula: true },
        { vencimento: '2026-12-10', valorOriginalCentavos: 9990, taxaMatricula: false },
      ],
    });
  });

  it('plano anual: 12 mensalidades, uma por mês, e termina 1 dia antes de completar 1 ano', () => {
    const c = gerarCronograma({
      inicio: '2026-12-10',
      duracaoMeses: 12,
      valorMensalCentavos: 14990,
      taxaMatriculaCentavos: 9990,
    });

    expect(c.fim).toBe('2027-12-09');
    const mensalidades = c.parcelas.filter((p) => !p.taxaMatricula);
    expect(mensalidades).toHaveLength(12);
    expect(mensalidades.map((p) => p.vencimento)).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
      '2027-04-10',
      '2027-05-10',
      '2027-06-10',
      '2027-07-10',
      '2027-08-10',
      '2027-09-10',
      '2027-10-10',
      '2027-11-10',
    ]);
    expect(mensalidades.every((p) => p.valorOriginalCentavos === 14990)).toBe(true);
  });

  it('a taxa de matrícula vem primeiro e só aparece uma vez', () => {
    const c = gerarCronograma({
      inicio: '2026-12-10',
      duracaoMeses: 6,
      valorMensalCentavos: 12990,
      taxaMatriculaCentavos: 9990,
    });

    expect(c.parcelas).toHaveLength(7); // 1 taxa + 6 mensalidades
    expect(c.parcelas[0]).toEqual({
      vencimento: '2026-12-10',
      valorOriginalCentavos: 9990,
      taxaMatricula: true,
    });
    expect(c.parcelas.filter((p) => p.taxaMatricula)).toHaveLength(1);
  });

  it('sem taxa de matrícula (não é a primeira assinatura): só as mensalidades', () => {
    const c = gerarCronograma({
      inicio: '2026-12-10',
      duracaoMeses: 6,
      valorMensalCentavos: 12990,
      taxaMatriculaCentavos: null,
    });

    expect(c.parcelas).toHaveLength(6);
    expect(c.parcelas.some((p) => p.taxaMatricula)).toBe(false);
  });

  it('começando dia 31: vence no último dia dos meses mais curtos, sem "escorregar"', () => {
    const c = gerarCronograma({
      inicio: '2027-01-31',
      duracaoMeses: 6,
      valorMensalCentavos: 12990,
      taxaMatriculaCentavos: null,
    });

    expect(c.parcelas.map((p) => p.vencimento)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31', // volta para 31 (conta sempre a partir do início, não do mês anterior)
      '2027-04-30',
      '2027-05-31',
      '2027-06-30',
    ]);
  });
});
