import type { INestApplication } from '@nestjs/common';
import { enderecoSchema, horarioSchema, unidadeComDetalhesSchema } from '@pulsefit/contracts';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('Unidades: endereço e horário de funcionamento', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let centro: string;

  const http = () => request(app.getHttpServer());
  const put = (caminho: string, corpo: object, token = tokenAdmin) =>
    http().put(caminho).set('Authorization', `Bearer ${token}`).send(corpo);

  const enderecoPaulista = {
    logradouro: 'Avenida Paulista',
    numero: '1500',
    bairro: 'Bela Vista',
    cep: '01310-200', // com traço: a API guarda só os números
  };

  const semana = [
    { diaDaSemana: 6, abre: '08:00', fecha: '18:00' },
    { diaDaSemana: 1, abre: '06:00', fecha: '23:00' },
  ];

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    tokenAdmin = await tokenDe(app, 'ADMIN');
    centro = (
      await prisma.unidade.create({
        data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /unidades', () => {
    it('cada unidade vem com o endereço e os horários, de segunda a domingo', async () => {
      await prisma.unidade.create({
        data: { nome: 'Savassi', cidade: 'Belo Horizonte', estado: 'MG', capacidadeMaxima: 80 },
      });
      await prisma.endereco.create({
        data: { unidadeId: centro, ...enderecoPaulista, cep: '01310200' },
      });
      await prisma.horarioFuncionamento.createMany({
        data: semana.map((h) => ({ ...h, unidadeId: centro })),
      });

      const res = await http().get('/unidades');

      expect(res.status).toBe(200);
      const [doCentro, daSavassi] = unidadeComDetalhesSchema.array().parse(res.body);
      expect(doCentro!.endereco).toEqual({
        logradouro: 'Avenida Paulista',
        numero: '1500',
        complemento: null,
        bairro: 'Bela Vista',
        cep: '01310200',
      });
      expect(doCentro!.horarios.map((h) => h.diaDaSemana)).toEqual([1, 6]); // em ordem
      expect(daSavassi!.endereco).toBeNull(); // ainda sem endereço
      expect(res.body[0].endereco).not.toHaveProperty('id'); // sem os ids internos
      expect(res.body[0].horarios[0]).not.toHaveProperty('unidadeId');
      expect(daSavassi!.horarios).toEqual([]);
    });
  });

  describe('PUT /unidades/:id/endereco', () => {
    it('cadastra e depois atualiza o endereço (nunca duplica)', async () => {
      const primeiro = await put(`/unidades/${centro}/endereco`, enderecoPaulista);
      expect(primeiro.status).toBe(200);
      expect(enderecoSchema.parse(primeiro.body)).toMatchObject({ cep: '01310200' });

      const segundo = await put(`/unidades/${centro}/endereco`, {
        ...enderecoPaulista,
        numero: '1578',
        complemento: 'Térreo',
      });
      expect(enderecoSchema.parse(segundo.body)).toMatchObject({
        numero: '1578',
        complemento: 'Térreo',
      });
      expect(await prisma.endereco.count()).toBe(1);
    });

    it('CEP inválido: 400 · unidade que não existe: 404 · não admin: 403', async () => {
      expect(
        (await put(`/unidades/${centro}/endereco`, { ...enderecoPaulista, cep: '123' })).status,
      ).toBe(400);
      expect((await put(`/unidades/${randomUUID()}/endereco`, enderecoPaulista)).status).toBe(404);
      const recepcao = await tokenDe(app, 'RECEPCAO');
      expect((await put(`/unidades/${centro}/endereco`, enderecoPaulista, recepcao)).status).toBe(
        403,
      );
    });
  });

  describe('PUT /unidades/:id/horarios', () => {
    it('troca a semana inteira de uma vez (o que não veio fica fechado)', async () => {
      await put(`/unidades/${centro}/horarios`, {
        horarios: [1, 2, 3, 4, 5, 6, 7].map((dia) => ({
          diaDaSemana: dia,
          abre: '06:00',
          fecha: '22:00',
        })),
      });

      const res = await put(`/unidades/${centro}/horarios`, { horarios: semana });

      expect(res.status).toBe(200);
      const horarios = horarioSchema.array().parse(res.body);
      expect(horarios).toEqual([
        { diaDaSemana: 1, abre: '06:00', fecha: '23:00' },
        { diaDaSemana: 6, abre: '08:00', fecha: '18:00' },
      ]);
      expect(await prisma.horarioFuncionamento.count()).toBe(2); // os outros 5 dias foram tirados
    });

    it('recusa: dia repetido, fecha antes de abrir, hora inválida (400) · não admin: 403', async () => {
      const recusa = async (horarios: object[]) =>
        (await put(`/unidades/${centro}/horarios`, { horarios })).status;

      expect(await recusa([semana[0]!, semana[0]!])).toBe(400);
      expect(await recusa([{ diaDaSemana: 1, abre: '22:00', fecha: '06:00' }])).toBe(400);
      expect(await recusa([{ diaDaSemana: 1, abre: '25:00', fecha: '26:00' }])).toBe(400);
      expect(await recusa([{ diaDaSemana: 8, abre: '06:00', fecha: '22:00' }])).toBe(400);

      const aluno = await tokenDe(app, 'ALUNO');
      expect((await put(`/unidades/${centro}/horarios`, { horarios: semana }, aluno)).status).toBe(
        403,
      );
    });

    it('unidade que não existe: 404', async () => {
      expect((await put(`/unidades/${randomUUID()}/horarios`, { horarios: semana })).status).toBe(
        404,
      );
    });
  });
});
