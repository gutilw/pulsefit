import { describe, expect, it } from 'vitest';
import { criarPlanoSchema } from './plano.ts';

const valido = { nome: 'Básico Mensal', valorMensalCentavos: 9990, duracaoMeses: 1 };

describe('criarPlanoSchema', () => {
  it('sem limite de aulas = ilimitado (null) e sem acesso a todas as unidades', () => {
    const r = criarPlanoSchema.parse(valido);
    expect(r.limiteAulasSemana).toBeNull();
    expect(r.acessoTodasUnidades).toBe(false);
  });

  it.each([
    ['valor em reais quebrados (99.9)', { valorMensalCentavos: 99.9 }],
    ['valor zero', { valorMensalCentavos: 0 }],
    ['duração zero', { duracaoMeses: 0 }],
    ['duração de 3 anos', { duracaoMeses: 36 }],
    ['duração de 3 meses (só 1, 6 ou 12)', { duracaoMeses: 3 }],
    ['limite de aulas zero', { limiteAulasSemana: 0 }],
  ])('recusa %s', (_, mudanca) => {
    expect(criarPlanoSchema.safeParse({ ...valido, ...mudanca }).success).toBe(false);
  });
});
