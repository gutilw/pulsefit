import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { describe, expect, it } from 'vitest';
import { criarAlunoSchema } from './aluno.ts';

const valido = {
  nome: 'Maria Souza',
  email: 'Maria@Email.com',
  senha: 'senha-forte',
  cpf: '529.982.247-25',
  nascimento: '1995-04-12',
  telefone: '(11) 98765-4321',
};

describe('criarAlunoSchema', () => {
  it('limpa CPF, telefone e e-mail', () => {
    const r = criarAlunoSchema.parse(valido);
    expect(r.cpf).toBe('52998224725');
    expect(r.telefone).toBe('11987654321');
    expect(r.email).toBe('maria@email.com');
    expect(r.nascimento).toBeInstanceOf(Date);
  });

  it.each([
    ['CPF inválido', { cpf: '529.982.247-24' }],
    ['senha curta', { senha: '1234567' }],
    ['nascimento no futuro', { nascimento: '2999-01-01' }],
    ['menor de 16 anos', { nascimento: somarDias(hojeEmBrasilia(), -365 * 10) }],
    ['data em formato brasileiro', { nascimento: '12/04/1995' }],
    ['telefone sem DDD', { telefone: '98765-4321' }],
  ])('recusa %s', (_, mudanca) => {
    expect(criarAlunoSchema.safeParse({ ...valido, ...mudanca }).success).toBe(false);
  });
});
