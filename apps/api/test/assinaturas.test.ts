import type { INestApplication } from '@nestjs/common';
import { assinaturaSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias, somarMeses } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('POST /assinaturas (contratar plano)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAluna: string;
  let alunaId: string;
  let blackAnualId: string;
  let centroId: string;

  const hoje = hojeEmBrasilia();
  /** "2026-12-10" → "2026-12-10T00:00:00.000Z" (como as datas voltam da API) */
  const iso = (data: string) => `${data}T00:00:00.000Z`;

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);

    await prisma.configValor.create({
      data: { chave: 'TAXA_MATRICULA', valorCentavos: 9990, vigenteDesde: new Date('2026-01-01') },
    });
    const black = await prisma.plano.create({
      data: { nome: 'Black Anual', valorMensalCentavos: 14990, duracaoMeses: 12 },
    });
    blackAnualId = black.id;
    const centro = await prisma.unidade.create({
      data: { nome: 'PulseFit Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
    });
    centroId = centro.id;

    const aluna = await prisma.aluno.create({
      data: {
        nome: 'Maria Souza',
        cpf: '52998224725',
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: { create: { email: 'maria@email.com', senhaHash: 'x', perfil: 'ALUNO' } },
      },
      include: { usuario: true },
    });
    alunaId = aluna.id;
    tokenAluna = await app.get(TokenService).gerarAccessToken(aluna.usuario);
  });

  afterAll(async () => {
    await app.close();
  });

  const contratar = (token: string, corpo: object) =>
    request(app.getHttpServer())
      .post('/assinaturas')
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);

  const pedidoBlack = () => ({ planoId: blackAnualId, unidadeId: centroId, formaPagamento: 'PIX' });

  it('a aluna contrata o Black Anual: 201, PENDENTE, de hoje até 1 dia antes de 1 ano', async () => {
    const res = await contratar(tokenAluna, pedidoBlack());

    expect(res.status).toBe(201);
    expect(assinaturaSchema.safeParse(res.body).success).toBe(true);
    expect(res.body).toMatchObject({
      alunoId: alunaId,
      planoId: blackAnualId,
      unidadeId: centroId,
      formaPagamento: 'PIX',
      status: 'PENDENTE',
      inicio: iso(hoje),
      fim: iso(somarDias(somarMeses(hoje, 12), -1)),
    });
  });

  it('primeira assinatura: taxa de matrícula + 12 mensalidades, todas ABERTAS', async () => {
    const res = await contratar(tokenAluna, pedidoBlack());
    const mensalidades = res.body.mensalidades as Array<Record<string, unknown>>;

    expect(mensalidades).toHaveLength(13);
    expect(mensalidades[0]).toMatchObject({
      taxaMatricula: true,
      valorOriginalCentavos: 9990,
      vencimento: iso(hoje),
    });
    expect(mensalidades.slice(1).every((m) => m.valorOriginalCentavos === 14990)).toBe(true);
    expect(mensalidades.every((m) => m.status === 'ABERTA')).toBe(true);
    expect(mensalidades[12]?.vencimento).toBe(iso(somarMeses(hoje, 11)));
    expect(await prisma.mensalidade.count()).toBe(13);
  });

  it('a taxa cobrada é a que está valendo HOJE (reajuste futuro não conta)', async () => {
    await prisma.configValor.createMany({
      data: [
        // reajuste que já começou a valer
        {
          chave: 'TAXA_MATRICULA',
          valorCentavos: 10990,
          vigenteDesde: new Date(somarDias(hoje, -1)),
        },
        // reajuste agendado para amanhã
        {
          chave: 'TAXA_MATRICULA',
          valorCentavos: 12990,
          vigenteDesde: new Date(somarDias(hoje, 1)),
        },
      ],
    });

    const res = await contratar(tokenAluna, pedidoBlack());
    expect(res.body.mensalidades[0]).toMatchObject({
      taxaMatricula: true,
      valorOriginalCentavos: 10990,
    });
  });

  it('segunda assinatura (a primeira foi cancelada): SEM taxa de matrícula', async () => {
    await contratar(tokenAluna, pedidoBlack());
    await prisma.assinatura.updateMany({ data: { status: 'CANCELADA' } });

    const res = await contratar(tokenAluna, pedidoBlack());

    expect(res.status).toBe(201);
    expect(res.body.mensalidades).toHaveLength(12);
    expect(res.body.mensalidades.some((m: { taxaMatricula: boolean }) => m.taxaMatricula)).toBe(
      false,
    );
  });

  it.each(['PENDENTE', 'ATIVA', 'SUSPENSA'] as const)(
    'quem já tem assinatura %s não pode contratar outra: 409',
    async (status) => {
      await contratar(tokenAluna, pedidoBlack());
      await prisma.assinatura.updateMany({ data: { status } });

      const res = await contratar(tokenAluna, pedidoBlack());

      expect(res.status).toBe(409);
      expect(await prisma.assinatura.count()).toBe(1);
    },
  );

  it('plano que não existe: 404', async () => {
    const res = await contratar(tokenAluna, {
      ...pedidoBlack(),
      planoId: '00000000-0000-4000-8000-000000000000',
    });
    expect(res.status).toBe(404);
  });

  it('plano desativado: 404', async () => {
    await prisma.plano.update({ where: { id: blackAnualId }, data: { ativo: false } });

    const res = await contratar(tokenAluna, pedidoBlack());
    expect(res.status).toBe(404);
    expect(await prisma.assinatura.count()).toBe(0);
  });

  it('unidade que não existe: 404', async () => {
    const res = await contratar(tokenAluna, {
      ...pedidoBlack(),
      unidadeId: '00000000-0000-4000-8000-000000000000',
    });
    expect(res.status).toBe(404);
  });

  it('forma de pagamento inválida: 400', async () => {
    const res = await contratar(tokenAluna, { ...pedidoBlack(), formaPagamento: 'DINHEIRO' });
    expect(res.status).toBe(400);
  });

  it('usuário ALUNO sem ficha de aluno: 404', async () => {
    const res = await contratar(await tokenDe(app, 'ALUNO'), pedidoBlack());
    expect(res.status).toBe(404);
  });

  it('só ALUNO contrata (a recepção não): 403', async () => {
    const res = await contratar(await tokenDe(app, 'RECEPCAO'), pedidoBlack());
    expect(res.status).toBe(403);
  });

  it('sem login: 401', async () => {
    const res = await request(app.getHttpServer()).post('/assinaturas').send(pedidoBlack());
    expect(res.status).toBe(401);
  });
});
