import type { INestApplication } from '@nestjs/common';
import { mensalidadeSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('POST /mensalidades/:id/pagamento', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAluna: string;
  let assinaturaId: string;
  let taxaId: string;
  let primeiraMensalidadeId: string;

  const hoje = hojeEmBrasilia();

  /** Cria um aluno com login e devolve o token dele */
  async function criarAluno(email: string, cpf: string) {
    const aluno = await prisma.aluno.create({
      data: {
        nome: email,
        cpf,
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: { create: { email, senhaHash: 'x', perfil: 'ALUNO' } },
      },
      include: { usuario: true },
    });
    return app.get(TokenService).gerarAccessToken(aluno.usuario);
  }

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    await prisma.configValor.create({
      data: { chave: 'TAXA_MATRICULA', valorCentavos: 9990, vigenteDesde: new Date('2026-01-01') },
    });
    const plano = await prisma.plano.create({
      data: { nome: 'Black Anual', valorMensalCentavos: 14990, duracaoMeses: 12 },
    });
    const unidade = await prisma.unidade.create({
      data: { nome: 'PulseFit Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
    });
    tokenAluna = await criarAluno('maria@email.com', '52998224725');

    // A aluna contrata o plano anual no PIX (usa a SUA rota da tarefa 16)
    const res = await request(app.getHttpServer())
      .post('/assinaturas')
      .set('Authorization', `Bearer ${tokenAluna}`)
      .send({ planoId: plano.id, unidadeId: unidade.id, formaPagamento: 'PIX' });
    assinaturaId = res.body.id;
    taxaId = res.body.mensalidades[0].id; // taxa de matrícula
    primeiraMensalidadeId = res.body.mensalidades[1].id; // 1ª mensalidade, vence hoje
  });

  afterAll(async () => {
    await app.close();
  });

  const pagar = (token: string, id: string) =>
    request(app.getHttpServer())
      .post(`/mensalidades/${id}/pagamento`)
      .set('Authorization', `Bearer ${token}`);

  const statusDaAssinatura = async () =>
    (await prisma.assinatura.findUniqueOrThrow({ where: { id: assinaturaId } })).status;

  describe('pagando em dia', () => {
    it('📘 exemplo do desafio: anual no PIX em dia = R$ 121,04', async () => {
      const res = await pagar(tokenAluna, primeiraMensalidadeId);

      expect(res.status).toBe(200);
      expect(mensalidadeSchema.safeParse(res.body).success).toBe(true);
      expect(res.body).toMatchObject({
        status: 'PAGA',
        valorOriginalCentavos: 14990,
        descontoCentavos: 2886,
        multaCentavos: 0,
        jurosCentavos: 0,
        valorPagoCentavos: 12104,
      });
      expect(res.body.pagoEm).not.toBeNull();
    });

    it('o primeiro pagamento deixa a assinatura ATIVA', async () => {
      expect(await statusDaAssinatura()).toBe('PENDENTE');
      await pagar(tokenAluna, primeiraMensalidadeId);
      expect(await statusDaAssinatura()).toBe('ATIVA');
    });

    it('taxa de matrícula: sem desconto do plano, só os 5% do PIX', async () => {
      const res = await pagar(tokenAluna, taxaId);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        descontoCentavos: 500, // 5% de 99,90 = 4,995 → 5,00
        valorPagoCentavos: 9490,
      });
    });
  });

  describe('pagando atrasado', () => {
    it('📘 exemplo do desafio: boleto com 5 dias de atraso = R$ 153,15', async () => {
      await prisma.assinatura.update({
        where: { id: assinaturaId },
        data: { formaPagamento: 'BOLETO' },
      });
      await prisma.mensalidade.update({
        where: { id: primeiraMensalidadeId },
        data: { vencimento: new Date(somarDias(hoje, -5)) },
      });

      const res = await pagar(tokenAluna, primeiraMensalidadeId);

      expect(res.body).toMatchObject({
        descontoCentavos: 0,
        multaCentavos: 300,
        jurosCentavos: 25,
        valorPagoCentavos: 15315,
      });
    });

    it('pagar tira a assinatura de SUSPENSA e volta para ATIVA', async () => {
      await prisma.assinatura.update({ where: { id: assinaturaId }, data: { status: 'SUSPENSA' } });
      await prisma.mensalidade.update({
        where: { id: primeiraMensalidadeId },
        data: { vencimento: new Date(somarDias(hoje, -15)) },
      });

      const res = await pagar(tokenAluna, primeiraMensalidadeId);

      expect(res.status).toBe(200);
      expect(await statusDaAssinatura()).toBe('ATIVA');
    });

    it('pagar NÃO reativa uma assinatura CANCELADA: 409', async () => {
      await prisma.assinatura.update({
        where: { id: assinaturaId },
        data: { status: 'CANCELADA' },
      });

      const res = await pagar(tokenAluna, primeiraMensalidadeId);

      expect(res.status).toBe(409);
      expect(await statusDaAssinatura()).toBe('CANCELADA');
    });
  });

  describe('o que não pode', () => {
    it('pagar duas vezes: a segunda dá 409 e o valor pago não muda', async () => {
      await pagar(tokenAluna, primeiraMensalidadeId);
      const segunda = await pagar(tokenAluna, primeiraMensalidadeId);

      expect(segunda.status).toBe(409);
      const m = await prisma.mensalidade.findUniqueOrThrow({
        where: { id: primeiraMensalidadeId },
      });
      expect(m.valorPagoCentavos).toBe(12104);
    });

    it('⚡ dois pagamentos AO MESMO TEMPO: só um passa', async () => {
      const [a, b] = await Promise.all([
        pagar(tokenAluna, primeiraMensalidadeId),
        pagar(tokenAluna, primeiraMensalidadeId),
      ]);

      expect([a.status, b.status].sort()).toEqual([200, 409]);
      expect(await prisma.mensalidade.count({ where: { status: 'PAGA' } })).toBe(1);
    });

    it('mensalidade de OUTRO aluno: 404 (nem conta que ela existe)', async () => {
      const tokenJoao = await criarAluno('joao@email.com', '11144477735');

      const res = await pagar(tokenJoao, primeiraMensalidadeId);

      expect(res.status).toBe(404);
      const m = await prisma.mensalidade.findUniqueOrThrow({
        where: { id: primeiraMensalidadeId },
      });
      expect(m.status).toBe('ABERTA');
    });

    it('mensalidade que não existe: 404', async () => {
      const res = await pagar(tokenAluna, '00000000-0000-4000-8000-000000000000');
      expect(res.status).toBe(404);
    });

    it('id que nem é um uuid: 400', async () => {
      const res = await pagar(tokenAluna, 'abc');
      expect(res.status).toBe(400);
    });

    it('só o ALUNO paga (a recepção não): 403', async () => {
      const res = await pagar(await tokenDe(app, 'RECEPCAO'), primeiraMensalidadeId);
      expect(res.status).toBe(403);
    });

    it('sem login: 401', async () => {
      const res = await request(app.getHttpServer()).post(
        `/mensalidades/${primeiraMensalidadeId}/pagamento`,
      );
      expect(res.status).toBe(401);
    });
  });
});
