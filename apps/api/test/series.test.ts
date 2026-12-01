import type { INestApplication } from '@nestjs/common';
import { diaDaSemana, hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('POST /aulas/serie (aulas recorrentes)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let base: { modalidadeId: string; instrutorId: string; salaId: string };

  const amanha = somarDias(hojeEmBrasilia(), 1);

  const criarSerie = (corpo: object, token = tokenAdmin) =>
    request(app.getHttpServer())
      .post('/aulas/serie')
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    tokenAdmin = await tokenDe(app, 'ADMIN');
    const unidade = await prisma.unidade.create({
      data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
    });
    const sala = await prisma.sala.create({
      data: { unidadeId: unidade.id, nome: 'Sala 1', capacidade: 20 },
    });
    const modalidade = await prisma.modalidade.create({
      data: { nome: 'Spinning', nivel: 'INTERMEDIARIO' },
    });
    const instrutor = await prisma.instrutor.create({
      data: {
        nome: 'Ana Lima',
        cpf: '52998224725',
        cref: '012345-G/SP',
        usuario: { create: { email: 'ana@pulsefit.dev', senhaHash: 'x', perfil: 'INSTRUTOR' } },
        modalidades: { connect: { id: modalidade.id } },
      },
    });
    base = { modalidadeId: modalidade.id, instrutorId: instrutor.id, salaId: sala.id };
  });

  afterAll(async () => {
    await app.close();
  });

  const serie = (mudancas: object = {}) => ({
    ...base,
    diasDaSemana: [diaDaSemana(amanha)], // o mesmo dia da semana de amanhã
    hora: '19:00',
    de: amanha,
    ate: somarDias(amanha, 27), // 4 semanas
    duracaoMin: 50,
    vagas: 20,
    ...mudancas,
  });

  it('cria uma aula por semana durante 4 semanas: 4 aulas com o mesmo serieId', async () => {
    const res = await criarSerie(serie());

    expect(res.status).toBe(201);
    expect(res.body.quantidade).toBe(4);
    expect(res.body.aulas).toHaveLength(4);
    expect(res.body.aulas.every((a: { serieId: string }) => a.serieId === res.body.serieId)).toBe(
      true,
    );
    expect(res.body.aulas.map((a: { inicio: string }) => a.inicio)).toEqual(
      [0, 7, 14, 21].map((d) => new Date(`${somarDias(amanha, d)}T19:00:00-03:00`).toISOString()),
    );
  });

  it('todos os dias por 2 semanas: 14 aulas', async () => {
    const res = await criarSerie(
      serie({ diasDaSemana: [0, 1, 2, 3, 4, 5, 6], ate: somarDias(amanha, 13) }),
    );
    expect(res.body.quantidade).toBe(14);
  });

  it('🤝 tudo ou nada: se UMA aula da série bate horário, NENHUMA é criada (409)', async () => {
    // Já existe uma aula na mesma sala, na 3ª semana da série, às 19:20
    const inicio = new Date(`${somarDias(amanha, 14)}T19:20:00-03:00`);
    await prisma.aula.create({
      data: { ...base, vagas: 10, inicio, fim: new Date(inicio.getTime() + 30 * 60_000) },
    });

    const res = await criarSerie(serie());

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('A sala já tem uma aula nesse horário');
    expect(await prisma.aula.count()).toBe(1); // só a que já existia
  });

  it('nenhum dia do período cai nos dias escolhidos: 400', async () => {
    const outroDia = (diaDaSemana(amanha) + 3) % 7;
    const res = await criarSerie(serie({ diasDaSemana: [outroDia], ate: amanha }));
    expect(res.status).toBe(400);
  });

  it('mais de 200 aulas: 400', async () => {
    const res = await criarSerie(
      serie({ diasDaSemana: [0, 1, 2, 3, 4, 5, 6], ate: somarDias(amanha, 250) }),
    );
    expect(res.status).toBe(400);
    expect(await prisma.aula.count()).toBe(0);
  });

  it('série começando no passado: 400', async () => {
    const ontem = somarDias(hojeEmBrasilia(), -1);
    const res = await criarSerie(serie({ diasDaSemana: [diaDaSemana(ontem)], de: ontem }));
    expect(res.status).toBe(400);
  });

  it('data final antes da inicial: 400', async () => {
    const res = await criarSerie(serie({ ate: somarDias(amanha, -1) }));
    expect(res.status).toBe(400);
  });

  it('hora em formato errado: 400', async () => {
    const res = await criarSerie(serie({ hora: '7h' }));
    expect(res.status).toBe(400);
  });

  it('INSTRUTOR não cria série: 403', async () => {
    const res = await criarSerie(serie(), await tokenDe(app, 'INSTRUTOR'));
    expect(res.status).toBe(403);
  });
});
