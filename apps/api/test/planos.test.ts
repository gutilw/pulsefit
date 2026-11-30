import type { INestApplication } from '@nestjs/common';
import { planoSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('/planos', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    tokenAdmin = await tokenDe(app, 'ADMIN');
  });

  afterAll(async () => {
    await app.close();
  });

  const basico = {
    nome: 'Básico Mensal',
    valorMensalCentavos: 9990,
    duracaoMeses: 1,
    limiteAulasSemana: 3,
  };
  const black = {
    nome: 'Black Anual',
    valorMensalCentavos: 14990,
    duracaoMeses: 12,
    acessoTodasUnidades: true,
  };

  const criarComo = (token: string, corpo: object) =>
    request(app.getHttpServer())
      .post('/planos')
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);

  describe('POST /planos', () => {
    it('ADMIN cadastra um plano: 201', async () => {
      const res = await criarComo(tokenAdmin, basico);

      expect(res.status).toBe(201);
      expect(planoSchema.safeParse(res.body).success).toBe(true);
      expect(res.body).toMatchObject({ ...basico, ativo: true, acessoTodasUnidades: false });
    });

    it('sem limite de aulas, o plano fica ilimitado (null)', async () => {
      const res = await criarComo(tokenAdmin, black);

      expect(res.status).toBe(201);
      expect(res.body.limiteAulasSemana).toBeNull();
    });

    it('🏁 INSTRUTOR não pode criar plano: 403', async () => {
      const res = await criarComo(await tokenDe(app, 'INSTRUTOR'), basico);

      expect(res.status).toBe(403);
      expect(await prisma.plano.count()).toBe(0);
    });

    it('ALUNO não pode criar plano: 403', async () => {
      const res = await criarComo(await tokenDe(app, 'ALUNO'), basico);
      expect(res.status).toBe(403);
    });

    it('sem login: 401', async () => {
      const res = await request(app.getHttpServer()).post('/planos').send(basico);
      expect(res.status).toBe(401);
    });

    it('valor em reais quebrados (99.90 em vez de 9990): 400', async () => {
      const res = await criarComo(tokenAdmin, { ...basico, valorMensalCentavos: 99.9 });

      expect(res.status).toBe(400);
      expect(res.body.erros).toHaveProperty('valorMensalCentavos');
    });
  });

  describe('GET /planos', () => {
    it('é público: funciona sem login', async () => {
      const res = await request(app.getHttpServer()).get('/planos');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('lista do mais barato para o mais caro', async () => {
      await criarComo(tokenAdmin, black);
      await criarComo(tokenAdmin, basico);

      const res = await request(app.getHttpServer()).get('/planos');

      expect(res.body.map((p: { nome: string }) => p.nome)).toEqual([
        'Básico Mensal',
        'Black Anual',
      ]);
    });

    it('não mostra planos desativados', async () => {
      await criarComo(tokenAdmin, basico);
      await criarComo(tokenAdmin, black);
      await prisma.plano.updateMany({ where: { nome: 'Black Anual' }, data: { ativo: false } });

      const res = await request(app.getHttpServer()).get('/planos');

      expect(res.body.map((p: { nome: string }) => p.nome)).toEqual(['Básico Mensal']);
    });
  });
});
