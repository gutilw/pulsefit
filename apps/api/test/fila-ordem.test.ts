import type { INestApplication } from '@nestjs/common';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco } from './criar-app';

/**
 * A fila de espera segue a ORDEM DE CHEGADA mesmo quando o relógio do servidor volta para trás
 * (o Windows e o Linux acertam a hora pela internet de tempos em tempos, e às vezes o ajuste
 * volta alguns milissegundos). Era o que fazia um teste da fila falhar de vez em quando.
 */
describe('Fila de espera: ordem de chegada, não do relógio', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let aulaId: string;
  let planoId: string;
  let unidadeId: string;
  let contador = 0;

  async function criarAluno() {
    contador++;
    const aluno = await prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: { create: { email: `a${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' } },
        assinaturas: {
          create: {
            planoId,
            unidadeId,
            formaPagamento: 'PIX',
            status: 'ATIVA',
            inicio: new Date(hojeEmBrasilia()),
            fim: new Date(somarDias(hojeEmBrasilia(), 365)),
          },
        },
      },
      include: { usuario: true },
    });
    return app.get(TokenService).gerarAccessToken(aluno.usuario);
  }

  const reservar = async (token: string) =>
    (
      await request(app.getHttpServer())
        .post(`/aulas/${aulaId}/reservas`)
        .set('Authorization', `Bearer ${token}`)
    ).body as { id: string; status: string; posicaoNaFila: number | null };

  const minhas = async (token: string) =>
    (
      await request(app.getHttpServer())
        .get('/reservas/minhas')
        .set('Authorization', `Bearer ${token}`)
    ).body as { posicaoNaFila: number | null }[];

  /** O relógio "volta" 1 segundo (só o Date é de mentira; o resto dos timers segue normal) */
  function relogioVoltaUmPouco() {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.now() - 1000));
  }

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    unidadeId = (
      await prisma.unidade.create({
        data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
      })
    ).id;
    planoId = (
      await prisma.plano.create({
        data: { nome: 'Black', valorMensalCentavos: 14990, duracaoMeses: 12 },
      })
    ).id;
    const sala = await prisma.sala.create({ data: { unidadeId, nome: 'Sala 1', capacidade: 30 } });
    const modalidade = await prisma.modalidade.create({
      data: { nome: 'Spinning', nivel: 'INICIANTE' },
    });
    const instrutor = await prisma.instrutor.create({
      data: {
        nome: 'Ana',
        cpf: '99999999999',
        cref: 'CREF-1',
        usuario: { create: { email: 'ana@pulsefit.dev', senhaHash: 'x', perfil: 'INSTRUTOR' } },
      },
    });
    const inicio = new Date(`${somarDias(hojeEmBrasilia(), 1)}T19:00:00-03:00`);
    aulaId = (
      await prisma.aula.create({
        data: {
          modalidadeId: modalidade.id,
          instrutorId: instrutor.id,
          salaId: sala.id,
          vagas: 1,
          inicio,
          fim: new Date(inicio.getTime() + 50 * 60_000),
        },
      })
    ).id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await app.close();
  });

  it('quem chegou depois fica atrás na fila, mesmo com o relógio voltando entre um e outro', async () => {
    const maria = await criarAluno();
    const joao = await criarAluno();
    const ana = await criarAluno();
    await reservar(maria); // pega a única vaga

    const doJoao = await reservar(joao); // 1º da fila
    relogioVoltaUmPouco();
    const daAna = await reservar(ana); // chegou DEPOIS, mas o relógio "voltou"

    expect(doJoao).toMatchObject({ status: 'ESPERA', posicaoNaFila: 1 });
    expect(daAna).toMatchObject({ status: 'ESPERA', posicaoNaFila: 2 });
    expect((await minhas(ana))[0]!.posicaoNaFila).toBe(2);
  });

  it('quando a vaga sai, é promovido quem CHEGOU primeiro na fila', async () => {
    const maria = await criarAluno();
    const joao = await criarAluno();
    const ana = await criarAluno();
    const daMaria = await reservar(maria);
    const doJoao = await reservar(joao);
    relogioVoltaUmPouco();
    const daAna = await reservar(ana);
    vi.useRealTimers();

    await request(app.getHttpServer())
      .delete(`/reservas/${daMaria.id}`)
      .set('Authorization', `Bearer ${maria}`);

    const status = async (id: string) =>
      (await prisma.reserva.findUniqueOrThrow({ where: { id } })).status;
    expect(await status(doJoao.id)).toBe('CONFIRMADA');
    expect(await status(daAna.id)).toBe('ESPERA');
  });
});
