import { describe, expect, it } from 'vitest';
import { loginSchema } from './auth.ts';

describe('loginSchema', () => {
  it('limpa espaços e deixa o e-mail em minúsculas', () => {
    expect(loginSchema.parse({ email: '  Aluno@PulseFit.dev ', senha: 'x' }).email).toBe(
      'aluno@pulsefit.dev',
    );
  });

  it('recusa e-mail inválido', () => {
    expect(loginSchema.safeParse({ email: 'aluno-sem-arroba', senha: 'x' }).success).toBe(false);
  });

  it('recusa senha vazia', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', senha: '' }).success).toBe(false);
  });
});
