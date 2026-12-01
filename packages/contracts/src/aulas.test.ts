import { describe, expect, it } from 'vitest';
import { criarAulaSchema, criarInstrutorSchema, criarModalidadeSchema } from './aulas.ts';

const id = '0d5f8e5a-3b1c-4e8f-9a2b-1c3d5e7f9a0b';

describe('criarModalidadeSchema', () => {
  it('descrição é opcional', () => {
    expect(criarModalidadeSchema.parse({ nome: 'Yoga', nivel: 'INICIANTE' }).descricao).toBeNull();
  });

  it('recusa nível desconhecido', () => {
    expect(criarModalidadeSchema.safeParse({ nome: 'Yoga', nivel: 'EXPERT' }).success).toBe(false);
  });
});

describe('criarInstrutorSchema', () => {
  const valido = {
    nome: 'Ana Lima',
    email: 'Ana@PulseFit.dev',
    senha: 'senha-da-ana',
    cpf: '529.982.247-25',
    cref: '012345-g/sp',
    modalidadeIds: [id],
  };

  it('limpa CPF, e-mail e CREF', () => {
    const r = criarInstrutorSchema.parse(valido);
    expect(r).toMatchObject({ cpf: '52998224725', email: 'ana@pulsefit.dev', cref: '012345-G/SP' });
  });

  it('precisa de pelo menos uma modalidade', () => {
    expect(criarInstrutorSchema.safeParse({ ...valido, modalidadeIds: [] }).success).toBe(false);
  });
});

describe('criarAulaSchema', () => {
  const valida = {
    modalidadeId: id,
    instrutorId: id,
    salaId: id,
    inicio: '2026-12-30T19:00:00-03:00',
    duracaoMin: 50,
    vagas: 20,
  };

  it('aceita uma aula válida', () => {
    expect(criarAulaSchema.safeParse(valida).success).toBe(true);
  });

  it.each([
    ['hora sem fuso', { inicio: '2026-12-30T19:00:00' }],
    ['só a data', { inicio: '2026-12-30' }],
    ['aula de 5 minutos', { duracaoMin: 5 }],
    ['aula de 5 horas', { duracaoMin: 300 }],
    ['zero vagas', { vagas: 0 }],
  ])('recusa %s', (_, mudanca) => {
    expect(criarAulaSchema.safeParse({ ...valida, ...mudanca }).success).toBe(false);
  });
});
