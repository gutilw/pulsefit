import type { INestApplication } from '@nestjs/common';
import { aulaDoInstrutorSchema, turmaSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('Turmas do instrutor: as aulas dele e os alunos inscritos', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ana: { id: string; token: string };
  let bruno: { id: string; token: string };
  let modalidadeId: string;
  let unidadeId: string;
  let contador = 0;

  const hoje = hojeEmBrasilia();
  const get = (caminho: string, token: string) =>
    request(app.getHttpServer()).get(caminho).set('Authorization', `Bearer ${token}`);

  async function criarInstrutor(nome: string) {
    contador++;
    const i = await prisma.instrutor.create({
      data: {
        nome,
        cpf: String(contador).padStart(11, '9'),
        cref: `CREF-${contador}`,
        usuario: {
          create: { email: `i${contador}@pulsefit.dev`, senhaHash: 'x', perfil: 'INSTRUTOR' },
        },
      },
      include: { usuario: true },
    });
    return { id: i.id, token: await app.get(TokenService).gerarAccessToken(i.usuario) };
  }

  async function criarAluno(nome: string) {
    contador++;
    return (
      await prisma.aluno.create({
        data: {
          nome,
          cpf: String(contador).padStart(11, '0'),
          nascimento: new Date('1995-04-12'),
          telefone: '11987654321',
          usuario: { create: { email: `a${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' } },
        },
      })
    ).id;
  }

  /** Uma aula do instrutor a `dias` de hoje, às `hora`h (cada aula na sua sala) */
  async function aula(instrutorId: string, dias: number, hora: number, cancelada = false) {
    contador++;
    const sala = await prisma.sala.create({
      data: { unidadeId, nome: `Sala ${contador}`, capacidade: 30 },
    });
    const inicio = new Date(
      `${somarDias(hoje, dias)}T${String(hora).padStart(2, '0')}:00:00-03:00`,
    );
    return (
      await prisma.aula.create({
        data: {
          modalidadeId,
          instrutorId,
          salaId: sala.id,
          vagas: 2,
          inicio,
          fim: new Date(inicio.getTime() + 50 * 60_000),
          canceladaEm: cancelada ? new Date() : null,
        },
      })
    ).id;
  }

  const inscrever = (
    aulaId: string,
    alunoId: string,
    status: 'CONFIRMADA' | 'ESPERA' | 'CANCELADA' | 'PRESENTE',
  ) => prisma.reserva.create({ data: { aulaId, alunoId, status } });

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
    modalidadeId = (
      await prisma.modalidade.create({ data: { nome: 'Spinning', nivel: 'INICIANTE' } })
    ).id;
    ana = await criarInstrutor('Ana');
    bruno = await criarInstrutor('Bruno');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /turmas', () => {
    it('as aulas DELE, de hoje até 7 dias, em ordem, com quantos estão na fila', async () => {
      const amanha = await aula(ana.id, 1, 19);
      await aula(ana.id, 0, 23); // hoje, mais tarde
      await aula(ana.id, -1, 19); // ontem: já passou
      await aula(ana.id, 9, 19); // daqui a 9 dias: longe demais
      await aula(ana.id, 2, 19, true); // cancelada
      await aula(bruno.id, 1, 7); // de outro instrutor
      await inscrever(amanha, await criarAluno('Carla'), 'ESPERA');

      const res = await get('/turmas', ana.token);

      expect(res.status).toBe(200);
      const aulas = aulaDoInstrutorSchema.array().parse(res.body);
      expect(aulas.map((a) => a.inicio)).toEqual([
        new Date(`${hoje}T23:00:00-03:00`).toISOString(),
        new Date(`${somarDias(hoje, 1)}T19:00:00-03:00`).toISOString(),
      ]);
      expect(aulas[1]).toMatchObject({ naFila: 1, modalidade: { nome: 'Spinning' } });
    });

    it('só instrutor usa (aluno: 403)', async () => {
      expect((await get('/turmas', await tokenDe(app, 'ALUNO'))).status).toBe(403);
    });
  });

  describe('GET /turmas/:aulaId', () => {
    it('lista quem tem vaga (por nome) e depois a fila (por ordem de chegada); sem canceladas', async () => {
      const aulaId = await aula(ana.id, 1, 19);
      await inscrever(aulaId, await criarAluno('Zeca'), 'CONFIRMADA');
      await inscrever(aulaId, await criarAluno('Beatriz'), 'CONFIRMADA');
      await inscrever(aulaId, await criarAluno('Otávio'), 'ESPERA'); // chegou primeiro na fila
      await inscrever(aulaId, await criarAluno('Amanda'), 'ESPERA');
      await inscrever(aulaId, await criarAluno('Cancelou'), 'CANCELADA');

      const res = await get(`/turmas/${aulaId}`, ana.token);

      expect(res.status).toBe(200);
      const turma = turmaSchema.parse(res.body);
      expect(
        turma.alunos.map(({ nome, status, posicaoNaFila }) => ({ nome, status, posicaoNaFila })),
      ).toEqual([
        { nome: 'Beatriz', status: 'CONFIRMADA', posicaoNaFila: null },
        { nome: 'Zeca', status: 'CONFIRMADA', posicaoNaFila: null },
        { nome: 'Otávio', status: 'ESPERA', posicaoNaFila: 1 },
        { nome: 'Amanda', status: 'ESPERA', posicaoNaFila: 2 },
      ]);
      expect(turma.aula).toMatchObject({ id: aulaId, naFila: 2 });
    });

    it('aula de OUTRO instrutor: 403 · o admin vê qualquer uma · aula que não existe: 404', async () => {
      const doBruno = await aula(bruno.id, 1, 7);

      expect((await get(`/turmas/${doBruno}`, ana.token)).status).toBe(403);
      expect((await get(`/turmas/${doBruno}`, await tokenDe(app, 'ADMIN'))).status).toBe(200);
      expect((await get(`/turmas/${randomUUID()}`, ana.token)).status).toBe(404);
    });
  });
});
