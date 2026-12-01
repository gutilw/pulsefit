import type { INestApplication } from '@nestjs/common';
import { reservaSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('POST /aulas/:aulaId/reservas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ids: { modalidadeId: string; instrutorId: string; salaId: string; unidadeId: string };
  let planoId: string;
  let contador = 0;

  const amanha = somarDias(hojeEmBrasilia(), 1);
  const em = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);

  /** Cria uma aula (padrão: amanhã às 19h, 50 min) */
  async function criarAula(vagas: number, inicio = em(amanha, '19:00')) {
    const aula = await prisma.aula.create({
      data: {
        modalidadeId: ids.modalidadeId,
        instrutorId: ids.instrutorId,
        salaId: ids.salaId,
        vagas,
        inicio,
        fim: new Date(inicio.getTime() + 50 * 60_000),
      },
    });
    return aula.id;
  }

  /** Cria um aluno com assinatura (padrão: ATIVA) e devolve o token dele */
  async function criarAluno(
    opcoes: { status?: 'ATIVA' | 'PENDENTE' | 'SUSPENSA'; bloqueadoAte?: Date } = {},
  ) {
    contador++;
    const aluno = await prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        bloqueadoAte: opcoes.bloqueadoAte ?? null,
        usuario: {
          create: { email: `aluno${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' },
        },
        assinaturas: {
          create: {
            planoId,
            unidadeId: ids.unidadeId,
            formaPagamento: 'PIX',
            status: opcoes.status ?? 'ATIVA',
            inicio: new Date(hojeEmBrasilia()),
            fim: new Date(somarDias(hojeEmBrasilia(), 365)),
          },
        },
      },
      include: { usuario: true },
    });
    return app.get(TokenService).gerarAccessToken(aluno.usuario);
  }

  const reservar = (token: string, aulaId: string) =>
    request(app.getHttpServer())
      .post(`/aulas/${aulaId}/reservas`)
      .set('Authorization', `Bearer ${token}`);

  const vagasOcupadas = async (aulaId: string) =>
    (await prisma.aula.findUniqueOrThrow({ where: { id: aulaId } })).vagasOcupadas;

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    const unidade = await prisma.unidade.create({
      data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
    });
    const sala = await prisma.sala.create({
      data: { unidadeId: unidade.id, nome: 'Sala 1', capacidade: 30 },
    });
    const modalidade = await prisma.modalidade.create({
      data: { nome: 'Spinning', nivel: 'INTERMEDIARIO' },
    });
    const instrutor = await prisma.instrutor.create({
      data: {
        nome: 'Ana',
        cpf: '99999999999',
        cref: 'CREF-1',
        usuario: { create: { email: 'ana@pulsefit.dev', senhaHash: 'x', perfil: 'INSTRUTOR' } },
        modalidades: { connect: { id: modalidade.id } },
      },
    });
    planoId = (
      await prisma.plano.create({
        data: { nome: 'Black', valorMensalCentavos: 14990, duracaoMeses: 12 }, // ilimitado
      })
    ).id;
    ids = {
      modalidadeId: modalidade.id,
      instrutorId: instrutor.id,
      salaId: sala.id,
      unidadeId: unidade.id,
    };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('vaga e fila', () => {
    it('com vaga: 201 CONFIRMADA e ocupa uma vaga', async () => {
      const aulaId = await criarAula(10);

      const res = await reservar(await criarAluno(), aulaId);

      expect(res.status).toBe(201);
      expect(reservaSchema.safeParse(res.body).success).toBe(true);
      expect(res.body).toMatchObject({ aulaId, status: 'CONFIRMADA', posicaoNaFila: null });
      expect(await vagasOcupadas(aulaId)).toBe(1);
    });

    it('aula lotada: entra na fila (ESPERA) na ordem de chegada, sem ocupar vaga', async () => {
      const aulaId = await criarAula(1);
      await reservar(await criarAluno(), aulaId); // pega a única vaga

      const segundo = await reservar(await criarAluno(), aulaId);
      const terceiro = await reservar(await criarAluno(), aulaId);

      expect(segundo.body).toMatchObject({ status: 'ESPERA', posicaoNaFila: 1 });
      expect(terceiro.body).toMatchObject({ status: 'ESPERA', posicaoNaFila: 2 });
      expect(await vagasOcupadas(aulaId)).toBe(1);
    });
  });

  describe('⚡ concorrência', () => {
    it('20 alunos AO MESMO TEMPO pela ÚLTIMA vaga: só 1 confirma, 19 vão para a fila', async () => {
      const aulaId = await criarAula(1);
      const tokens = await Promise.all(Array.from({ length: 20 }, () => criarAluno()));

      const respostas = await Promise.all(tokens.map((t) => reservar(t, aulaId)));

      expect(respostas.every((r) => r.status === 201)).toBe(true);
      const status = respostas.map((r) => r.body.status);
      expect(status.filter((s) => s === 'CONFIRMADA')).toHaveLength(1);
      expect(status.filter((s) => s === 'ESPERA')).toHaveLength(19);
      expect(await vagasOcupadas(aulaId)).toBe(1);

      // a fila tem as posições 1, 2, ..., 19, sem repetir nem pular
      const posicoes = respostas
        .filter((r) => r.body.status === 'ESPERA')
        .map((r) => r.body.posicaoNaFila as number)
        .sort((a, b) => a - b);
      expect(posicoes).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    });

    it('20 alunos ao mesmo tempo por 5 vagas: exatamente 5 confirmam', async () => {
      const aulaId = await criarAula(5);
      const tokens = await Promise.all(Array.from({ length: 20 }, () => criarAluno()));

      const respostas = await Promise.all(tokens.map((t) => reservar(t, aulaId)));

      expect(respostas.filter((r) => r.body.status === 'CONFIRMADA')).toHaveLength(5);
      expect(await vagasOcupadas(aulaId)).toBe(5);
      expect(await prisma.reserva.count({ where: { aulaId, status: 'ESPERA' } })).toBe(15);
    });
  });

  describe('regras (usam a SUA função motivoParaNaoReservar)', () => {
    it('reservar duas vezes a mesma aula: 409', async () => {
      const aulaId = await criarAula(10);
      const token = await criarAluno();
      await reservar(token, aulaId);

      const res = await reservar(token, aulaId);

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Você já tem uma reserva ativa nesta aula');
      expect(await vagasOcupadas(aulaId)).toBe(1);
    });

    it('sem assinatura ATIVA: 409', async () => {
      const res = await reservar(await criarAluno({ status: 'PENDENTE' }), await criarAula(10));
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Você precisa de uma assinatura ativa para reservar');
    });

    it('bloqueado por faltas: 409', async () => {
      const bloqueadoAte = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      const res = await reservar(await criarAluno({ bloqueadoAte }), await criarAula(10));
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Você está bloqueado para novas reservas por causa de faltas');
    });

    it('limite semanal do plano: com limite 1, a 2ª aula da semana é recusada', async () => {
      await prisma.plano.update({ where: { id: planoId }, data: { limiteAulasSemana: 1 } });
      const token = await criarAluno();
      const manha = await criarAula(10, em(amanha, '07:00'));
      const noite = await criarAula(10, em(amanha, '19:00'));

      expect((await reservar(token, manha)).status).toBe(201);
      const res = await reservar(token, noite);

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Você já atingiu o limite de 1 aulas por semana do seu plano');
    });

    it('reserva CANCELADA não conta no limite semanal', async () => {
      await prisma.plano.update({ where: { id: planoId }, data: { limiteAulasSemana: 1 } });
      const token = await criarAluno();
      const manha = await criarAula(10, em(amanha, '07:00'));
      const noite = await criarAula(10, em(amanha, '19:00'));
      await reservar(token, manha);
      await prisma.reserva.updateMany({ data: { status: 'CANCELADA', canceladaEm: new Date() } });

      expect((await reservar(token, noite)).status).toBe(201);
    });

    it('aula daqui a 8 dias: 409', async () => {
      const aulaId = await criarAula(10, em(somarDias(hojeEmBrasilia(), 8), '19:00'));
      const res = await reservar(await criarAluno(), aulaId);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Só é possível reservar com até 7 dias de antecedência');
    });

    it('aula cancelada: 409', async () => {
      const aulaId = await criarAula(10);
      await prisma.aula.update({ where: { id: aulaId }, data: { canceladaEm: new Date() } });

      const res = await reservar(await criarAluno(), aulaId);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Esta aula foi cancelada');
    });
  });

  describe('o que não pode', () => {
    it('aula que não existe: 404', async () => {
      const res = await reservar(await criarAluno(), '00000000-0000-4000-8000-000000000000');
      expect(res.status).toBe(404);
    });

    it('id de aula inválido: 400', async () => {
      const res = await reservar(await criarAluno(), 'abc');
      expect(res.status).toBe(400);
    });

    it('usuário ALUNO sem ficha de aluno: 404', async () => {
      const res = await reservar(await tokenDe(app, 'ALUNO'), await criarAula(10));
      expect(res.status).toBe(404);
    });

    it('só ALUNO reserva (a recepção não): 403', async () => {
      const res = await reservar(await tokenDe(app, 'RECEPCAO'), await criarAula(10));
      expect(res.status).toBe(403);
    });

    it('sem login: 401', async () => {
      const aulaId = await criarAula(10);
      expect((await request(app.getHttpServer()).post(`/aulas/${aulaId}/reservas`)).status).toBe(
        401,
      );
    });
  });
});
