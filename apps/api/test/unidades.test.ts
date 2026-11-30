import type { INestApplication } from '@nestjs/common';
import { unidadeSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('/unidades', () => {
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

  const centro = {
    nome: 'PulseFit Centro',
    cidade: 'São Paulo',
    estado: 'SP',
    capacidadeMaxima: 120,
  };
  const savassi = {
    nome: 'PulseFit Savassi',
    cidade: 'Belo Horizonte',
    estado: 'mg',
    capacidadeMaxima: 80,
  };

  describe('POST /unidades', () => {
    it('cadastra uma unidade e devolve 201 com ela', async () => {
      const res = await request(app.getHttpServer())
        .post('/unidades')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send(centro);

      expect(res.status).toBe(201);
      expect(unidadeSchema.safeParse(res.body).success).toBe(true);
      expect(res.body).toMatchObject(centro);
    });

    it('grava de verdade no banco', async () => {
      await request(app.getHttpServer())
        .post('/unidades')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send(savassi);

      const noBanco = await prisma.unidade.findMany();
      expect(noBanco).toHaveLength(1);
      expect(noBanco[0]?.estado).toBe('MG'); // o porteiro (Zod) deixou em maiúsculas
    });

    it('recusa dados inválidos com 400 e diz o que está errado', async () => {
      const res = await request(app.getHttpServer())
        .post('/unidades')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ ...centro, capacidadeMaxima: 0 });

      expect(res.status).toBe(400);
      expect(res.body.erros).toHaveProperty('capacidadeMaxima');
      expect(await prisma.unidade.count()).toBe(0);
    });
  });

  describe('permissões', () => {
    it('GET /unidades é público: funciona sem login', async () => {
      const res = await request(app.getHttpServer()).get('/unidades');
      expect(res.status).toBe(200);
    });

    it('POST /unidades sem login: 401', async () => {
      const res = await request(app.getHttpServer()).post('/unidades').send(centro);

      expect(res.status).toBe(401);
      expect(await prisma.unidade.count()).toBe(0);
    });

    it('POST /unidades com pulseira falsa: 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/unidades')
        .set('Authorization', 'Bearer pulseira-falsificada')
        .send(centro);

      expect(res.status).toBe(401);
    });

    it.each(['ALUNO', 'INSTRUTOR', 'RECEPCAO'] as const)(
      'POST /unidades com perfil %s: 403',
      async (perfil) => {
        const token = await tokenDe(app, perfil);
        const res = await request(app.getHttpServer())
          .post('/unidades')
          .set('Authorization', `Bearer ${token}`)
          .send(centro);

        expect(res.status).toBe(403);
        expect(await prisma.unidade.count()).toBe(0);
      },
    );
  });

  describe('GET /unidades', () => {
    it('devolve lista vazia quando não há unidades', async () => {
      const res = await request(app.getHttpServer()).get('/unidades');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('lista as unidades em ordem alfabética de nome', async () => {
      await request(app.getHttpServer())
        .post('/unidades')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send(savassi);
      await request(app.getHttpServer())
        .post('/unidades')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send(centro);

      const res = await request(app.getHttpServer()).get('/unidades');

      expect(res.status).toBe(200);
      expect(res.body.map((u: { nome: string }) => u.nome)).toEqual([
        'PulseFit Centro',
        'PulseFit Savassi',
      ]);
    });
  });
});
