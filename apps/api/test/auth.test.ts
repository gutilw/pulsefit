import type { INestApplication } from '@nestjs/common';
import { loginRespostaSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { gerarHashSenha } from '../src/auth/senha';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco } from './criar-app';

describe('POST /auth/login', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let idDoInstrutor: string;

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    const instrutor = await prisma.usuario.create({
      data: {
        email: 'instrutor@pulsefit.dev',
        senhaHash: await gerarHashSenha('senha-forte-123'),
        perfil: 'INSTRUTOR',
      },
    });
    idDoInstrutor = instrutor.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const login = (corpo: object) => request(app.getHttpServer()).post('/auth/login').send(corpo);

  it('com e-mail e senha certos: responde 200 com o token e o usuário', async () => {
    const res = await login({ email: 'instrutor@pulsefit.dev', senha: 'senha-forte-123' });

    expect(res.status).toBe(200);
    expect(loginRespostaSchema.safeParse(res.body).success).toBe(true);
    expect(res.body.usuario).toEqual({
      id: idDoInstrutor,
      email: 'instrutor@pulsefit.dev',
      perfil: 'INSTRUTOR',
    });
  });

  it('o token devolvido é uma pulseira válida, com o id e o perfil certos', async () => {
    const res = await login({ email: 'instrutor@pulsefit.dev', senha: 'senha-forte-123' });

    const dados = await app.get(TokenService).verificarAccessToken(res.body.accessToken);
    expect(dados.sub).toBe(idDoInstrutor);
    expect(dados.perfil).toBe('INSTRUTOR');
  });

  it('nunca devolve a senha (nem o hash)', async () => {
    const res = await login({ email: 'instrutor@pulsefit.dev', senha: 'senha-forte-123' });

    expect(JSON.stringify(res.body)).not.toContain('senha');
    expect(JSON.stringify(res.body)).not.toContain('scrypt');
  });

  it('aceita o e-mail com maiúsculas e espaços', async () => {
    const res = await login({ email: '  Instrutor@PulseFit.dev ', senha: 'senha-forte-123' });
    expect(res.status).toBe(200);
  });

  it('com senha errada: responde 401', async () => {
    const res = await login({ email: 'instrutor@pulsefit.dev', senha: 'senha-errada' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('E-mail ou senha inválidos');
  });

  it('com e-mail que não existe: responde 401 com a MESMA mensagem', async () => {
    // A mesma mensagem nos dois casos: assim ninguém descobre quais e-mails têm conta.
    const res = await login({ email: 'ninguem@pulsefit.dev', senha: 'senha-forte-123' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('E-mail ou senha inválidos');
  });

  it('com dados mal preenchidos: responde 400', async () => {
    const res = await login({ email: 'sem-arroba', senha: '' });

    expect(res.status).toBe(400);
    expect(res.body.erros).toHaveProperty('email');
    expect(res.body.erros).toHaveProperty('senha');
  });
});
