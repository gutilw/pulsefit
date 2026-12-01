import type { INestApplication } from '@nestjs/common';
import { minhaAssinaturaSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('GET /assinaturas/minha', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAluna: string;
  let pedido: { planoId: string; unidadeId: string; formaPagamento: string };

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await prisma.configValor.create({
      data: { chave: 'TAXA_MATRICULA', valorCentavos: 9990, vigenteDesde: new Date('2026-01-01') },
    });
    const plano = await prisma.plano.create({
      data: {
        nome: 'Plus Semestral',
        valorMensalCentavos: 12990,
        duracaoMeses: 6,
        limiteAulasSemana: 5,
      },
    });
    const unidade = await prisma.unidade.create({
      data: { nome: 'PulseFit Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
    });
    const aluna = await prisma.aluno.create({
      data: {
        nome: 'Maria',
        cpf: '52998224725',
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: { create: { email: 'maria@email.com', senhaHash: 'x', perfil: 'ALUNO' } },
      },
      include: { usuario: true },
    });
    tokenAluna = await app.get(TokenService).gerarAccessToken(aluna.usuario);
    pedido = { planoId: plano.id, unidadeId: unidade.id, formaPagamento: 'PIX' };
  });

  afterAll(async () => {
    await app.close();
  });

  const minha = (token = tokenAluna) =>
    request(app.getHttpServer()).get('/assinaturas/minha').set('Authorization', `Bearer ${token}`);

  it('sem assinatura: 200 com corpo vazio (null)', async () => {
    const res = await minha();
    expect(res.status).toBe(200);
    expect(res.body === null || res.text === '' || res.text === 'null').toBe(true);
  });

  it('com assinatura: traz plano, unidade e mensalidades em ordem', async () => {
    await request(app.getHttpServer())
      .post('/assinaturas')
      .set('Authorization', `Bearer ${tokenAluna}`)
      .send(pedido);

    const res = await minha();

    expect(res.status).toBe(200);
    expect(minhaAssinaturaSchema.safeParse(res.body).success).toBe(true);
    expect(res.body).toMatchObject({
      status: 'PENDENTE',
      plano: { nome: 'Plus Semestral', duracaoMeses: 6, valorMensalCentavos: 12990 },
      unidade: { nome: 'PulseFit Centro' },
    });
    expect(res.body.mensalidades).toHaveLength(7); // taxa + 6
    expect(res.body.mensalidades[0].taxaMatricula).toBe(true);
  });

  it('assinatura cancelada não aparece', async () => {
    await request(app.getHttpServer())
      .post('/assinaturas')
      .set('Authorization', `Bearer ${tokenAluna}`)
      .send(pedido);
    await prisma.assinatura.updateMany({ data: { status: 'CANCELADA' } });

    const res = await minha();
    expect(res.body === null || res.text === '' || res.text === 'null').toBe(true);
  });

  it('só ALUNO: 403 para recepção', async () => {
    expect((await minha(await tokenDe(app, 'RECEPCAO'))).status).toBe(403);
  });
});
