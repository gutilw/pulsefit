import { describe, expect, it } from 'vitest';
import { contratarPlanoSchema } from './assinatura.ts';

const valido = {
  planoId: '0d5f8e5a-3b1c-4e8f-9a2b-1c3d5e7f9a0b',
  unidadeId: '6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a0b',
  formaPagamento: 'PIX',
};

describe('contratarPlanoSchema', () => {
  it('aceita dados válidos', () => {
    expect(contratarPlanoSchema.safeParse(valido).success).toBe(true);
  });

  it.each([
    ['forma de pagamento desconhecida', { formaPagamento: 'DINHEIRO' }],
    ['plano que não é um id', { planoId: 'black-anual' }],
    ['sem unidade', { unidadeId: undefined }],
  ])('recusa %s', (_, mudanca) => {
    expect(contratarPlanoSchema.safeParse({ ...valido, ...mudanca }).success).toBe(false);
  });
});
