import type { INestApplication } from '@nestjs/common';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('DELETE /reservas/:id (cancelar)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ids: { modalidadeId: string; instrutorId: string; salaId: string; unidadeId: string };
  let planoId: string;
  let contador = 0;

  const amanha = somarDias(hojeEmBrasilia(), 1);
  const daquiA = (horas: number) => new Date(Date.now() + horas * 60 * 60 * 1000);

  async function criarAula(
    vagas: number,
    inicio = new Date(`${amanha}T19:00:00-03:00`),
    duracaoMin = 50,
  ) {
    return (
      await prisma.aula.create({
        data: {
          modalidadeId: ids.modalidadeId,
          instrutorId: ids.instrutorId,
          salaId: ids.salaId,
          vagas,
          inicio,
          fim: new Date(inicio.getTime() + duracaoMin * 60_000),
        },
      })
    ).id;
  }

  /** Cria um aluno com assinatura ATIVA; devolve token e id */
  async function criarAluno() {
    contador++;
    const aluno = await prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: {
          create: { email: `aluno${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' },
        },
        assinaturas: {
          create: {
            planoId,
            unidadeId: ids.unidadeId,
            formaPagamento: 'PIX',
            status: 'ATIVA',
            inicio: new Date(hojeEmBrasilia()),
            fim: new Date(somarDias(hojeEmBrasilia(), 365)),
          },
        },
      },
      include: { usuario: true },
    });
    return { id: aluno.id, token: await app.get(TokenService).gerarAccessToken(aluno.usuario) };
  }

  const reservar = async (token: string, aulaId: string) =>
    (
      await request(app.getHttpServer())
        .post(`/aulas/${aulaId}/reservas`)
        .set('Authorization', `Bearer ${token}`)
    ).body as { id: string; status: string };

  const cancelar = (token: string, reservaId: string) =>
    request(app.getHttpServer())
      .delete(`/reservas/${reservaId}`)
      .set('Authorization', `Bearer ${token}`);

  const statusDa = async (reservaId: string) =>
    (await prisma.reserva.findUniqueOrThrow({ where: { id: reservaId } })).status;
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
        data: { nome: 'Black', valorMensalCentavos: 14990, duracaoMeses: 12 },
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

  describe('cancelando com antecedência (2h ou mais)', () => {
    it('sem fila: CANCELADA e a vaga volta a ficar livre', async () => {
      const aulaId = await criarAula(10);
      const maria = await criarAluno();
      const reserva = await reservar(maria.token, aulaId);

      const res = await cancelar(maria.token, reserva.id);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        reserva: { id: reserva.id, status: 'CANCELADA' },
        promovida: null,
        bloqueadoAte: null,
      });
      expect(res.body.reserva.canceladaEm).not.toBeNull();
      expect(await vagasOcupadas(aulaId)).toBe(0);
    });

    it('🎟️ com fila: o 1º da fila ganha a vaga automaticamente', async () => {
      const aulaId = await criarAula(1);
      const [ana, bia, caio] = [await criarAluno(), await criarAluno(), await criarAluno()];
      const rAna = await reservar(ana.token, aulaId); // CONFIRMADA
      const rBia = await reservar(bia.token, aulaId); // 1º da fila
      const rCaio = await reservar(caio.token, aulaId); // 2º da fila

      const res = await cancelar(ana.token, rAna.id);

      expect(res.body.promovida).toEqual({ id: rBia.id, alunoId: bia.id });
      expect(await statusDa(rBia.id)).toBe('CONFIRMADA');
      expect(await statusDa(rCaio.id)).toBe('ESPERA');
      expect(await vagasOcupadas(aulaId)).toBe(1); // a vaga passou da Ana para a Bia
    });

    it('sair da FILA (ESPERA) é sempre sem penalidade e não mexe nas vagas', async () => {
      const aulaId = await criarAula(1, daquiA(1)); // aula daqui a 1 hora
      const [ana, bia] = [await criarAluno(), await criarAluno()];
      await reservar(ana.token, aulaId);
      const rBia = await reservar(bia.token, aulaId); // ESPERA

      const res = await cancelar(bia.token, rBia.id);

      expect(res.body.reserva.status).toBe('CANCELADA');
      expect(await vagasOcupadas(aulaId)).toBe(1);
    });
  });

  describe('cancelando em cima da hora (menos de 2h)', () => {
    it('vira FALTA, mas a vaga ainda passa para o 1º da fila', async () => {
      const aulaId = await criarAula(1, daquiA(1));
      const [ana, bia] = [await criarAluno(), await criarAluno()];
      const rAna = await reservar(ana.token, aulaId);
      const rBia = await reservar(bia.token, aulaId);

      const res = await cancelar(ana.token, rAna.id);

      expect(res.body.reserva.status).toBe('FALTA');
      expect(await statusDa(rBia.id)).toBe('CONFIRMADA');
    });

    it('🚫 a 3ª falta em 30 dias bloqueia novas reservas por 7 dias', async () => {
      const ana = await criarAluno();
      let bloqueadoAte: string | null = null;
      for (const hora of [0.5, 1, 1.5]) {
        const aulaId = await criarAula(10, daquiA(hora), 20); // aulas curtas, sem bater horário
        const r = await reservar(ana.token, aulaId);
        bloqueadoAte = (await cancelar(ana.token, r.id)).body.bloqueadoAte;
      }

      const seteDias = Date.now() + 7 * 24 * 60 * 60 * 1000;
      expect(Math.abs(new Date(bloqueadoAte!).getTime() - seteDias)).toBeLessThan(60_000);

      // e agora não consegue reservar mais nada
      const outra = await request(app.getHttpServer())
        .post(`/aulas/${await criarAula(10)}/reservas`)
        .set('Authorization', `Bearer ${ana.token}`);
      expect(outra.status).toBe(409);
      expect(outra.body.message).toBe(
        'Você está bloqueado para novas reservas por causa de faltas',
      );
    });

    it('2 faltas ainda não bloqueiam', async () => {
      const ana = await criarAluno();
      for (const hora of [0.5, 1]) {
        const r = await reservar(ana.token, await criarAula(10, daquiA(hora), 20));
        expect((await cancelar(ana.token, r.id)).body.bloqueadoAte).toBeNull();
      }
    });
  });

  describe('o que não pode', () => {
    it('cancelar duas vezes: 409', async () => {
      const maria = await criarAluno();
      const r = await reservar(maria.token, await criarAula(10));
      await cancelar(maria.token, r.id);

      const res = await cancelar(maria.token, r.id);
      expect(res.status).toBe(409);
    });

    it('aula que já começou: 409', async () => {
      const maria = await criarAluno();
      const aulaId = await criarAula(10);
      const r = await reservar(maria.token, aulaId);
      await prisma.aula.update({
        where: { id: aulaId },
        data: { inicio: daquiA(-0.5), fim: daquiA(0.5) },
      });

      const res = await cancelar(maria.token, r.id);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('A aula já começou');
    });

    it('reserva de OUTRO aluno: 404', async () => {
      const [maria, joao] = [await criarAluno(), await criarAluno()];
      const r = await reservar(maria.token, await criarAula(10));

      const res = await cancelar(joao.token, r.id);
      expect(res.status).toBe(404);
      expect(await statusDa(r.id)).toBe('CONFIRMADA');
    });

    it('id inválido: 400', async () => {
      const res = await cancelar((await criarAluno()).token, 'abc');
      expect(res.status).toBe(400);
    });

    it('RECEPCAO: 403', async () => {
      const res = await cancelar(
        await tokenDe(app, 'RECEPCAO'),
        '00000000-0000-4000-8000-000000000000',
      );
      expect(res.status).toBe(403);
    });
  });

  it('⚡ cancelar e reservar AO MESMO TEMPO: as vagas nunca ficam erradas', async () => {
    const aulaId = await criarAula(3);
    const alunos = await Promise.all(Array.from({ length: 8 }, () => criarAluno()));
    const reservas = await Promise.all(alunos.slice(0, 5).map((a) => reservar(a.token, aulaId)));
    const confirmadas = alunos
      .slice(0, 5)
      .map((a, i) => ({ ...a, reservaId: reservas[i]!.id, status: reservas[i]!.status }))
      .filter((a) => a.status === 'CONFIRMADA');

    // 2 confirmados cancelam enquanto 3 novos alunos tentam reservar, tudo junto
    await Promise.all([
      cancelar(confirmadas[0]!.token, confirmadas[0]!.reservaId),
      cancelar(confirmadas[1]!.token, confirmadas[1]!.reservaId),
      ...alunos.slice(5).map((a) => reservar(a.token, aulaId)),
    ]);

    const naAula = await prisma.reserva.count({ where: { aulaId, status: 'CONFIRMADA' } });
    expect(await vagasOcupadas(aulaId)).toBe(naAula); // o contador bate com a realidade
    expect(naAula).toBe(3); // a aula continua cheia (a fila preencheu as vagas)
  });
});
