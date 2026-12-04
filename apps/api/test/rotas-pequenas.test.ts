import type { INestApplication } from '@nestjs/common';
import { exercicioSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

/** Rotas pequenas que ainda não tinham teste próprio */
describe('Rotas pequenas', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const get = (caminho: string, token?: string) => {
    const r = request(app.getHttpServer()).get(caminho);
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  };
  const post = (caminho: string, token: string) =>
    request(app.getHttpServer()).post(caminho).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /exercicios (o catálogo para montar fichas)', () => {
    it('qualquer pessoa logada vê, por grupo muscular e depois por nome', async () => {
      for (const [nome, grupoMuscular] of [
        ['Supino', 'Peito'],
        ['Agachamento', 'Pernas'],
        ['Crucifixo', 'Peito'],
      ]) {
        await prisma.exercicio.create({ data: { nome: nome!, grupoMuscular: grupoMuscular! } });
      }

      const res = await get('/exercicios', await tokenDe(app, 'ALUNO'));

      expect(res.status).toBe(200);
      const lista = exercicioSchema.array().parse(res.body);
      expect(lista.map((e) => e.nome)).toEqual(['Crucifixo', 'Supino', 'Agachamento']);
      expect(Object.keys(res.body[0]).sort()).toEqual(['grupoMuscular', 'id', 'nome']);
    });

    it('sem login: 401', async () => {
      expect((await get('/exercicios')).status).toBe(401);
    });
  });

  describe('POST /lembretes/* (o admin roda os robôs na hora)', () => {
    it('o admin roda os dois lembretes (sem nada para avisar: 0 enviados)', async () => {
      const admin = await tokenDe(app, 'ADMIN');

      const aulas = await post('/lembretes/aulas', admin);
      const mensalidades = await post('/lembretes/mensalidades', admin);

      expect(aulas.status).toBe(200);
      expect(aulas.body).toEqual({ enviados: 0 });
      expect(mensalidades.status).toBe(200);
      expect(mensalidades.body).toEqual({ enviados: 0 });
    });

    it('quem não é admin: 403', async () => {
      const recepcao = await tokenDe(app, 'RECEPCAO');
      expect((await post('/lembretes/aulas', recepcao)).status).toBe(403);
      expect((await post('/lembretes/mensalidades', recepcao)).status).toBe(403);
    });
  });
});
