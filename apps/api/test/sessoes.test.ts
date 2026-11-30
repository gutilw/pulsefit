import type { INestApplication } from '@nestjs/common';
import { loginRespostaSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { gerarHashSenha } from '../src/auth/senha';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco } from './criar-app';

/** Pega o cookie "pulsefit_sessao=..." da resposta (ou undefined). */
function cookieDaSessao(res: request.Response): string | undefined {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return cookies.find((c) => c.startsWith('pulsefit_sessao='));
}

/** Só o "nome=valor", para mandar de volta na próxima requisição. */
const valor = (cookie: string | undefined) => cookie?.split(';')[0] ?? '';

describe('sessões: renovar a pulseira (refresh) e sair (logout)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await prisma.usuario.create({
      data: {
        email: 'ana@pulsefit.dev',
        senhaHash: await gerarHashSenha('senha-da-ana'),
        perfil: 'ALUNO',
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const logar = () =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@pulsefit.dev', senha: 'senha-da-ana' });
  const renovar = (cookie: string | undefined) =>
    request(app.getHttpServer()).post('/auth/refresh').set('Cookie', valor(cookie));

  it('o login entrega a pulseira de renovação num cookie protegido', async () => {
    const cookie = cookieDaSessao(await logar());

    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('o banco guarda só o HASH da pulseira, nunca ela mesma', async () => {
    const cookie = cookieDaSessao(await logar());
    const tokenPuro = decodeURIComponent(valor(cookie).split('=')[1] ?? '');

    const sessao = await prisma.sessao.findFirstOrThrow();
    expect(sessao.tokenHash).not.toBe(tokenPuro);
  });

  it('com o cookie, renova: nova pulseira de acesso + nova pulseira de renovação', async () => {
    const cookie1 = cookieDaSessao(await logar());

    const res = await renovar(cookie1);

    expect(res.status).toBe(200);
    expect(loginRespostaSchema.safeParse(res.body).success).toBe(true);
    expect(res.body.usuario.email).toBe('ana@pulsefit.dev');
    const cookie2 = cookieDaSessao(res);
    expect(valor(cookie2)).not.toBe(valor(cookie1));
  });

  it('dá para renovar várias vezes seguidas, sempre com a pulseira mais nova', async () => {
    let cookie = cookieDaSessao(await logar());
    for (let i = 0; i < 3; i++) {
      const res = await renovar(cookie);
      expect(res.status).toBe(200);
      cookie = cookieDaSessao(res);
    }
  });

  it('sem cookie: 401', async () => {
    const res = await request(app.getHttpServer()).post('/auth/refresh');
    expect(res.status).toBe(401);
  });

  it('com pulseira inventada: 401', async () => {
    const res = await renovar('pulsefit_sessao=inventada');
    expect(res.status).toBe(401);
  });

  it('pulseira vencida: 401', async () => {
    const cookie = cookieDaSessao(await logar());
    await prisma.sessao.updateMany({ data: { expiraEm: new Date(Date.now() - 1000) } });

    const res = await renovar(cookie);
    expect(res.status).toBe(401);
  });

  it('🚨 pulseira velha usada de novo (sinal de roubo): encerra TODAS as sessões', async () => {
    const cookieVelho = cookieDaSessao(await logar());
    const cookieNovo = cookieDaSessao(await renovar(cookieVelho));

    // Finge que a troca aconteceu há 1 minuto e alguém tenta usar a pulseira velha
    await prisma.sessao.updateMany({
      where: { revogadaEm: { not: null } },
      data: { revogadaEm: new Date(Date.now() - 60_000) },
    });
    const ladrao = await renovar(cookieVelho);
    expect(ladrao.status).toBe(401);

    // Por segurança, até a pulseira nova (do dono de verdade) deixa de valer
    const dono = await renovar(cookieNovo);
    expect(dono.status).toBe(401);
    expect(await prisma.sessao.count({ where: { revogadaEm: null } })).toBe(0);
  });

  it('logout: 204, apaga o cookie e a pulseira deixa de valer', async () => {
    const cookie = cookieDaSessao(await logar());

    const res = await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Cookie', valor(cookie));
    expect(res.status).toBe(204);
    expect(cookieDaSessao(res)).toMatch(/pulsefit_sessao=;/);

    const depois = await renovar(cookie);
    expect(depois.status).toBe(401);
  });

  it('logout sem estar logado não dá erro', async () => {
    const res = await request(app.getHttpServer()).post('/auth/logout');
    expect(res.status).toBe(204);
  });
});
