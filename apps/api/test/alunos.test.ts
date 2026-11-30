import type { INestApplication } from '@nestjs/common';
import { alunoSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('/alunos', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenRecepcao: string;

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    tokenRecepcao = await tokenDe(app, 'RECEPCAO');
  });

  afterAll(async () => {
    await app.close();
  });

  const maria = {
    nome: 'Maria Souza',
    email: 'maria@email.com',
    senha: 'senha-da-maria',
    cpf: '529.982.247-25',
    nascimento: '1995-04-12',
    telefone: '(11) 98765-4321',
  };
  const joao = {
    nome: 'João Lima',
    email: 'joao@email.com',
    senha: 'senha-do-joao',
    cpf: '111.444.777-35',
    nascimento: '1988-11-30',
    telefone: '(31) 3333-4444',
  };

  const cadastrarComo = (token: string, corpo: object) =>
    request(app.getHttpServer())
      .post('/alunos')
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);

  const listarComo = (token: string) =>
    request(app.getHttpServer()).get('/alunos').set('Authorization', `Bearer ${token}`);

  describe('POST /alunos', () => {
    it('RECEPCAO cadastra um aluno: 201, com CPF e telefone só com números', async () => {
      const res = await cadastrarComo(tokenRecepcao, maria);

      expect(res.status).toBe(201);
      expect(alunoSchema.safeParse(res.body).success).toBe(true);
      expect(res.body).toMatchObject({
        nome: 'Maria Souza',
        cpf: '52998224725',
        telefone: '11987654321',
        usuario: { email: 'maria@email.com', perfil: 'ALUNO' },
      });
      expect(res.body.nascimento).toMatch(/^1995-04-12/);
    });

    it('nunca devolve a senha (nem o hash)', async () => {
      const res = await cadastrarComo(tokenRecepcao, maria);

      expect(JSON.stringify(res.body)).not.toContain('senha');
      expect(JSON.stringify(res.body)).not.toContain('scrypt');
    });

    it('o aluno cadastrado já consegue fazer login', async () => {
      await cadastrarComo(tokenRecepcao, maria);

      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'maria@email.com', senha: 'senha-da-maria' });

      expect(login.status).toBe(200);
      expect(login.body.usuario.perfil).toBe('ALUNO');
    });

    it('ADMIN também pode cadastrar', async () => {
      const res = await cadastrarComo(await tokenDe(app, 'ADMIN'), maria);
      expect(res.status).toBe(201);
    });

    it('CPF repetido: 409, e nada novo é gravado', async () => {
      await cadastrarComo(tokenRecepcao, maria);
      const res = await cadastrarComo(tokenRecepcao, { ...joao, cpf: maria.cpf });

      expect(res.status).toBe(409);
      expect(await prisma.aluno.count()).toBe(1);
      expect(await prisma.usuario.count({ where: { perfil: 'ALUNO' } })).toBe(1);
    });

    it('e-mail repetido: 409', async () => {
      await cadastrarComo(tokenRecepcao, maria);
      const res = await cadastrarComo(tokenRecepcao, { ...joao, email: maria.email });

      expect(res.status).toBe(409);
      expect(await prisma.aluno.count()).toBe(1);
    });

    it('CPF inválido: 400', async () => {
      const res = await cadastrarComo(tokenRecepcao, { ...maria, cpf: '529.982.247-24' });

      expect(res.status).toBe(400);
      expect(res.body.erros).toHaveProperty('cpf');
    });

    it.each(['INSTRUTOR', 'ALUNO'] as const)('%s não pode cadastrar aluno: 403', async (perfil) => {
      const res = await cadastrarComo(await tokenDe(app, perfil), maria);

      expect(res.status).toBe(403);
      expect(await prisma.aluno.count()).toBe(0);
    });

    it('sem login: 401', async () => {
      const res = await request(app.getHttpServer()).post('/alunos').send(maria);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /alunos', () => {
    it('RECEPCAO vê os alunos em ordem alfabética, sem senha', async () => {
      await cadastrarComo(tokenRecepcao, maria);
      await cadastrarComo(tokenRecepcao, joao);

      const res = await listarComo(tokenRecepcao);

      expect(res.status).toBe(200);
      expect(res.body.map((a: { nome: string }) => a.nome)).toEqual(['João Lima', 'Maria Souza']);
      expect(res.body[0].usuario).toEqual({
        id: expect.any(String),
        email: 'joao@email.com',
        perfil: 'ALUNO',
      });
      expect(JSON.stringify(res.body)).not.toContain('scrypt');
    });

    it('ADMIN também vê a lista', async () => {
      const res = await listarComo(await tokenDe(app, 'ADMIN'));
      expect(res.status).toBe(200);
    });

    it('ALUNO não vê a lista de outros alunos: 403', async () => {
      const res = await listarComo(await tokenDe(app, 'ALUNO'));
      expect(res.status).toBe(403);
    });

    it('sem login: 401', async () => {
      const res = await request(app.getHttpServer()).get('/alunos');
      expect(res.status).toBe(401);
    });
  });
});
