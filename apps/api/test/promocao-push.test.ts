import type { INestApplication } from '@nestjs/common';
import type { AvisoPush } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { EnviadorPush } from '../src/push/enviador-push';
import { criarApp, limparBanco } from './criar-app';

describe('Push: avisar quem saiu da lista de espera', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ids: { modalidadeId: string; instrutorId: string; salaId: string; unidadeId: string };
  let planoId: string;
  let contador = 0;

  const amanha = somarDias(hojeEmBrasilia(), 1);

  async function criarAula(vagas: number) {
    const inicio = new Date(`${amanha}T19:00:00-03:00`);
    return (
      await prisma.aula.create({
        data: {
          modalidadeId: ids.modalidadeId,
          instrutorId: ids.instrutorId,
          salaId: ids.salaId,
          vagas,
          inicio,
          fim: new Date(inicio.getTime() + 50 * 60_000),
        },
        select: { id: true },
      })
    ).id;
  }

  /** Aluno com assinatura ATIVA e um aparelho inscrito no push */
  async function criarAluno() {
    contador++;
    const aluno = await prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: {
          create: {
            email: `aluno${contador}@email.com`,
            senhaHash: 'x',
            perfil: 'ALUNO',
            inscricoesPush: {
              create: { endpoint: `https://push.exemplo/${contador}`, p256dh: 'p', auth: 'a' },
            },
          },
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
    return {
      id: aluno.id,
      endpoint: `https://push.exemplo/${contador}`,
      token: await app.get(TokenService).gerarAccessToken(aluno.usuario),
    };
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

  /** Espia o envio de push; devolve a lista do que foi enviado (para quem e o quê) */
  function espiarPush() {
    const enviados: { endpoint: string; aviso: AvisoPush }[] = [];
    vi.spyOn(app.get(EnviadorPush), 'enviar').mockImplementation(async (destino, aviso) => {
      enviados.push({ endpoint: destino.endpoint, aviso });
      return 'ENTREGUE';
    });
    return enviados;
  }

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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('quem tinha vaga cancelou: o 1º da fila é promovido E recebe o push', async () => {
    const aulaId = await criarAula(1);
    const maria = await criarAluno();
    const joao = await criarAluno();
    const reservaMaria = await reservar(maria.token, aulaId);
    const reservaJoao = await reservar(joao.token, aulaId);
    expect(reservaJoao.status).toBe('ESPERA');
    const enviados = espiarPush();

    const res = await cancelar(maria.token, reservaMaria.id);

    expect(res.status).toBe(200);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.endpoint).toBe(joao.endpoint); // só o João, não a Maria
    expect(enviados[0]!.aviso).toMatchObject({ url: '/reservas' });
    expect(enviados[0]!.aviso.titulo).toMatch(/vaga/i);
    expect(enviados[0]!.aviso.corpo).toContain('Spinning');
    expect(enviados[0]!.aviso.corpo).toContain('19:00'); // horário de Brasília
  });

  it('o push só sai DEPOIS de a promoção estar gravada', async () => {
    const aulaId = await criarAula(1);
    const maria = await criarAluno();
    const joao = await criarAluno();
    const reservaMaria = await reservar(maria.token, aulaId);
    const reservaJoao = await reservar(joao.token, aulaId);

    let statusNaHoraDoPush: string | undefined;
    vi.spyOn(app.get(EnviadorPush), 'enviar').mockImplementation(async () => {
      statusNaHoraDoPush = (
        await prisma.reserva.findUniqueOrThrow({ where: { id: reservaJoao.id } })
      ).status;
      return 'ENTREGUE';
    });

    await cancelar(maria.token, reservaMaria.id);

    expect(statusNaHoraDoPush).toBe('CONFIRMADA');
  });

  it('sem fila, ou saindo da fila: ninguém é promovido, nenhum push', async () => {
    const aulaId = await criarAula(1);
    const maria = await criarAluno();
    const joao = await criarAluno();
    const reservaMaria = await reservar(maria.token, aulaId);
    const reservaJoao = await reservar(joao.token, aulaId);
    const enviados = espiarPush();

    await cancelar(joao.token, reservaJoao.id); // João sai da fila
    await cancelar(maria.token, reservaMaria.id); // Maria cancela, mas a fila está vazia

    expect(enviados).toHaveLength(0);
  });

  it('se o push falhar, o cancelamento e a promoção continuam valendo', async () => {
    const aulaId = await criarAula(1);
    const maria = await criarAluno();
    const joao = await criarAluno();
    const reservaMaria = await reservar(maria.token, aulaId);
    const reservaJoao = await reservar(joao.token, aulaId);
    vi.spyOn(app.get(EnviadorPush), 'enviar').mockRejectedValue(new Error('serviço fora do ar'));

    const res = await cancelar(maria.token, reservaMaria.id);

    expect(res.status).toBe(200);
    const joaoAgora = await prisma.reserva.findUniqueOrThrow({ where: { id: reservaJoao.id } });
    expect(joaoAgora.status).toBe('CONFIRMADA');
  });
});
