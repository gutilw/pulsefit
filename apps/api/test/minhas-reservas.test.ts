import type { INestApplication } from '@nestjs/common';
import { minhaReservaSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('GET /reservas/minhas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: { modalidadeId: string; instrutorId: string; salaId: string };
  let planoId: string;
  let unidadeId: string;
  let contador = 0;

  const dia = (n: number) => somarDias(hojeEmBrasilia(), n);

  async function criarAula(vagas: number, diaDaAula: string, hora = '19:00') {
    const inicio = new Date(`${diaDaAula}T${hora}:00-03:00`);
    return (
      await prisma.aula.create({
        data: { ...base, vagas, inicio, fim: new Date(inicio.getTime() + 50 * 60_000) },
      })
    ).id;
  }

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
            inicio: new Date(dia(0)),
            fim: new Date(dia(365)),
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
    ).body as { id: string };

  const minhas = (token: string) =>
    request(app.getHttpServer()).get('/reservas/minhas').set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    const unidade = await prisma.unidade.create({
      data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
    });
    unidadeId = unidade.id;
    const sala = await prisma.sala.create({
      data: { unidadeId, nome: 'Sala de Bikes', capacidade: 30 },
    });
    const modalidade = await prisma.modalidade.create({
      data: { nome: 'Spinning', nivel: 'INTERMEDIARIO' },
    });
    const instrutor = await prisma.instrutor.create({
      data: {
        nome: 'Ana Lima',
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
    base = { modalidadeId: modalidade.id, instrutorId: instrutor.id, salaId: sala.id };
  });

  afterAll(async () => {
    await app.close();
  });

  it('lista as reservas ativas, da aula mais próxima para a mais distante, com os dados da aula', async () => {
    const maria = await criarAluno();
    const depois = await criarAula(10, dia(3));
    const antes = await criarAula(10, dia(1));
    await reservar(maria.token, depois);
    await reservar(maria.token, antes);

    const res = await minhas(maria.token);

    expect(res.status).toBe(200);
    expect(res.body.every((r: unknown) => minhaReservaSchema.safeParse(r).success)).toBe(true);
    expect(res.body.map((r: { aulaId: string }) => r.aulaId)).toEqual([antes, depois]);
    expect(res.body[0]).toMatchObject({
      status: 'CONFIRMADA',
      posicaoNaFila: null,
      aula: {
        modalidade: { nome: 'Spinning' },
        instrutor: { nome: 'Ana Lima' },
        sala: { nome: 'Sala de Bikes' },
      },
    });
  });

  it('quem está na fila vê a posição', async () => {
    const [ana, bia, caio] = [await criarAluno(), await criarAluno(), await criarAluno()];
    const aulaId = await criarAula(1, dia(1));
    await reservar(ana.token, aulaId);
    await reservar(bia.token, aulaId);
    await reservar(caio.token, aulaId);

    const res = await minhas(caio.token);
    expect(res.body[0]).toMatchObject({ status: 'ESPERA', posicaoNaFila: 2 });
  });

  it('não mostra reservas canceladas nem de aulas que já acabaram', async () => {
    const maria = await criarAluno();
    const cancelada = await reservar(maria.token, await criarAula(10, dia(2)));
    await prisma.reserva.update({
      where: { id: cancelada.id },
      data: { status: 'CANCELADA', canceladaEm: new Date() },
    });
    const passadaId = await criarAula(10, dia(1));
    await reservar(maria.token, passadaId);
    await prisma.aula.update({
      where: { id: passadaId },
      data: {
        inicio: new Date(Date.now() - 3 * 3600_000),
        fim: new Date(Date.now() - 2 * 3600_000),
      },
    });

    expect((await minhas(maria.token)).body).toEqual([]);
  });

  it('não mostra reservas de OUTROS alunos', async () => {
    const [maria, joao] = [await criarAluno(), await criarAluno()];
    await reservar(maria.token, await criarAula(10, dia(1)));

    expect((await minhas(joao.token)).body).toEqual([]);
  });

  it('só ALUNO: 403 para recepção', async () => {
    expect((await minhas(await tokenDe(app, 'RECEPCAO'))).status).toBe(403);
  });
});
