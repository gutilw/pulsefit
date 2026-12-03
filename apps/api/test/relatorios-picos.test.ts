import type { INestApplication } from '@nestjs/common';
import { modalidadeProcuradaSchema, picosSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

const UMA_HORA = 60 * 60_000;

/** Dia da semana no padrão ISO: 1 = segunda ... 7 = domingo */
const diaIso = (data: string) => {
  const n = new Date(`${data}T12:00:00Z`).getUTCDay();
  return n === 0 ? 7 : n;
};

describe('Relatórios: horários de pico e modalidades mais procuradas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let centro: string;
  let savassi: string;
  let contador = 0;

  const hoje = hojeEmBrasilia();
  const http = () => request(app.getHttpServer());

  async function criarAluno() {
    contador++;
    return (
      await prisma.aluno.create({
        data: {
          nome: `Aluno ${contador}`,
          cpf: String(contador).padStart(11, '0'),
          nascimento: new Date('1995-04-12'),
          telefone: '11987654321',
          usuario: { create: { email: `a${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' } },
        },
      })
    ).id;
  }

  /** Uma entrada (já com saída) numa unidade, num dia e hora de Brasília */
  async function checkin(unidadeId: string, dia: string, hora: string) {
    const entrada = new Date(`${dia}T${hora}:00-03:00`);
    await prisma.checkin.create({
      data: {
        alunoId: await criarAluno(),
        unidadeId,
        entrada,
        saida: new Date(entrada.getTime() + UMA_HORA),
      },
    });
  }

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    tokenAdmin = await tokenDe(app, 'ADMIN');
    centro = (
      await prisma.unidade.create({
        data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
      })
    ).id;
    savassi = (
      await prisma.unidade.create({
        data: { nome: 'Savassi', cidade: 'Belo Horizonte', estado: 'MG', capacidadeMaxima: 80 },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /relatorios/picos', () => {
    const picos = (query: string, token = tokenAdmin) =>
      http().get(`/relatorios/picos?${query}`).set('Authorization', `Bearer ${token}`);

    it('conta as entradas por dia da semana × hora (horário de Brasília), só da unidade pedida', async () => {
      const semanaPassada = somarDias(hoje, -7);
      const anteontem = somarDias(hoje, -2);
      await checkin(centro, semanaPassada, '07:10');
      await checkin(centro, semanaPassada, '07:55'); // mesma hora (7h)
      await checkin(centro, anteontem, '19:05');
      await checkin(centro, anteontem, '23:30'); // 23h de Brasília já é outro dia em UTC
      await checkin(savassi, anteontem, '19:20'); // outra unidade: não conta

      const res = await picos(`unidadeId=${centro}`);

      expect(res.status).toBe(200);
      const relatorio = picosSchema.parse(res.body);
      expect(relatorio.semanas).toBe(8);
      expect(relatorio.celulas).toEqual(
        expect.arrayContaining([
          { diaDaSemana: diaIso(semanaPassada), hora: 7, checkins: 2 },
          { diaDaSemana: diaIso(anteontem), hora: 19, checkins: 1 },
          { diaDaSemana: diaIso(anteontem), hora: 23, checkins: 1 },
        ]),
      );
      expect(relatorio.celulas).toHaveLength(3);
    });

    it('só olha as últimas N semanas', async () => {
      await checkin(centro, somarDias(hoje, -3), '08:00');
      await checkin(centro, somarDias(hoje, -40), '08:00'); // ~6 semanas atrás
      await checkin(centro, somarDias(hoje, -100), '08:00'); // fora das 8 semanas

      const oito = picosSchema.parse((await picos(`unidadeId=${centro}`)).body);
      const quatro = picosSchema.parse((await picos(`unidadeId=${centro}&semanas=4`)).body);

      const total = (r: typeof oito) => r.celulas.reduce((soma, c) => soma + c.checkins, 0);
      expect(total(oito)).toBe(2);
      expect(total(quatro)).toBe(1);
    });

    it('sem unidade ou com semanas inválidas: 400 · quem não é admin: 403', async () => {
      expect((await picos('')).status).toBe(400);
      expect((await picos(`unidadeId=${centro}&semanas=0`)).status).toBe(400);
      expect((await picos(`unidadeId=${centro}`, await tokenDe(app, 'RECEPCAO'))).status).toBe(403);
    });
  });

  describe('GET /relatorios/modalidades', () => {
    const modalidades = (query = '', token = tokenAdmin) =>
      http().get(`/relatorios/modalidades?${query}`).set('Authorization', `Bearer ${token}`);

    it('ordena da mais procurada para a menos (reservas com vaga + fila, sem canceladas)', async () => {
      const sala = await prisma.sala.create({
        data: { unidadeId: centro, nome: 'Sala 1', capacidade: 30 },
      });
      const instrutor = await prisma.instrutor.create({
        data: {
          nome: 'Ana',
          cpf: '99999999999',
          cref: 'CREF-1',
          usuario: { create: { email: 'ana@pulsefit.dev', senhaHash: 'x', perfil: 'INSTRUTOR' } },
        },
      });
      const criarModalidade = async (nome: string) =>
        (await prisma.modalidade.create({ data: { nome, nivel: 'INICIANTE' } })).id;
      const spinning = await criarModalidade('Spinning');
      const yoga = await criarModalidade('Yoga');
      await criarModalidade('Pilates'); // ninguém reservou

      let hora = 6;
      /** Uma aula N dias a partir de hoje, cada uma num horário diferente */
      const aula = async (modalidadeId: string, dias: number, cancelada = false) => {
        hora++;
        const inicio = new Date(
          `${somarDias(hoje, dias)}T${String(hora).padStart(2, '0')}:00:00-03:00`,
        );
        return (
          await prisma.aula.create({
            data: {
              modalidadeId,
              instrutorId: instrutor.id,
              salaId: sala.id,
              vagas: 10,
              inicio,
              fim: new Date(inicio.getTime() + 50 * 60_000),
              canceladaEm: cancelada ? new Date() : null,
            },
          })
        ).id;
      };
      const reserva = async (
        aulaId: string,
        status: 'CONFIRMADA' | 'ESPERA' | 'CANCELADA' | 'PRESENTE',
      ) => prisma.reserva.create({ data: { aulaId, alunoId: await criarAluno(), status } });

      const spinningAmanha = await aula(spinning, 1);
      await reserva(spinningAmanha, 'CONFIRMADA');
      await reserva(spinningAmanha, 'CONFIRMADA');
      await reserva(spinningAmanha, 'ESPERA');
      await reserva(spinningAmanha, 'CANCELADA'); // não conta

      const yogaSemanaPassada = await aula(yoga, -7);
      await reserva(yogaSemanaPassada, 'PRESENTE');

      await reserva(await aula(yoga, -60), 'PRESENTE'); // fora dos 30 dias
      await reserva(await aula(yoga, 2, true), 'CONFIRMADA'); // aula cancelada: não conta

      const res = await modalidades();

      expect(res.status).toBe(200);
      const lista = modalidadeProcuradaSchema.array().parse(res.body);
      expect(lista.map(({ nome, reservas, naFila }) => ({ nome, reservas, naFila }))).toEqual([
        { nome: 'Spinning', reservas: 3, naFila: 1 },
        { nome: 'Yoga', reservas: 1, naFila: 0 },
        { nome: 'Pilates', reservas: 0, naFila: 0 },
      ]);

      // Com 90 dias, a aula de 60 dias atrás entra
      const noventa = modalidadeProcuradaSchema.array().parse((await modalidades('dias=90')).body);
      expect(noventa.find((m) => m.nome === 'Yoga')!.reservas).toBe(2);
    });

    it('período inválido: 400 · quem não é admin: 403', async () => {
      expect((await modalidades('dias=0')).status).toBe(400);
      expect((await modalidades('', await tokenDe(app, 'ALUNO'))).status).toBe(403);
    });
  });
});
