import type { INestApplication } from '@nestjs/common';
import { alunoResumoSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('GET /alunos/resumo (para escolher um aluno numa lista)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const resumo = (token: string) =>
    request(app.getHttpServer()).get('/alunos/resumo').set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    for (const [i, nome] of ['Zeca', 'Ana'].entries()) {
      await prisma.aluno.create({
        data: {
          nome,
          cpf: String(i + 1).padStart(11, '0'),
          nascimento: new Date('1995-04-12'),
          telefone: '11987654321',
          usuario: { create: { email: `${nome}@email.com`, senhaHash: 'x', perfil: 'ALUNO' } },
        },
      });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('o instrutor vê só id e nome, em ordem alfabética (nada de CPF ou telefone)', async () => {
    const res = await resumo(await tokenDe(app, 'INSTRUTOR'));

    expect(res.status).toBe(200);
    const alunos = alunoResumoSchema.array().parse(res.body);
    expect(alunos.map((a) => a.nome)).toEqual(['Ana', 'Zeca']);
    expect(Object.keys(res.body[0]).sort()).toEqual(['id', 'nome']);
  });

  it('admin e recepção também podem; aluno não (403)', async () => {
    expect((await resumo(await tokenDe(app, 'ADMIN'))).status).toBe(200);
    expect((await resumo(await tokenDe(app, 'RECEPCAO'))).status).toBe(200);
    expect((await resumo(await tokenDe(app, 'ALUNO'))).status).toBe(403);
  });
});
