import { describe, expect, it } from 'vitest';
import { criarUnidadeSchema } from './unidade.ts';

const valida = {
  nome: 'PulseFit Centro',
  cidade: 'São Paulo',
  estado: 'sp',
  capacidadeMaxima: 120,
};

describe('criarUnidadeSchema', () => {
  it('aceita dados válidos e deixa o estado em maiúsculas', () => {
    const r = criarUnidadeSchema.parse(valida);
    expect(r.estado).toBe('SP');
  });

  it('tira espaços sobrando do nome', () => {
    expect(criarUnidadeSchema.parse({ ...valida, nome: '  PulseFit Centro ' }).nome).toBe(
      'PulseFit Centro',
    );
  });

  it.each([
    ['nome curto', { nome: 'PF' }],
    ['estado com 3 letras', { estado: 'SPP' }],
    ['capacidade zero', { capacidadeMaxima: 0 }],
    ['capacidade quebrada', { capacidadeMaxima: 10.5 }],
    ['capacidade como texto', { capacidadeMaxima: '120' }],
  ])('recusa %s', (_, mudanca) => {
    expect(criarUnidadeSchema.safeParse({ ...valida, ...mudanca }).success).toBe(false);
  });
});
