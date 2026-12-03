import type { INestApplication } from '@nestjs/common';
import { inadimplenciaSchema, ocupacaoSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('Relatórios: ocupação das aulas e inadimplência', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let unidadeId: string;
  let planoId: string;
  let contador = 0;

  const hoje = hojeEmBrasilia();
  const http = () => request(app.getHttpServer());
  const get = (caminho: string, token = tokenAdmin) =>
    http().get(caminho).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    tokenAdmin = await tokenDe(app, 'ADMIN');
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
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /relatorios/ocupacao', () => {
    async function instrutor(nome: string) {
      contador++;
      return (
        await prisma.instrutor.create({
          data: {
            nome,
            cpf: String(contador).padStart(11, '9'),
            cref: `CREF-${contador}`,
            usuario: {
              create: { email: `i${contador}@pulsefit.dev`, senhaHash: 'x', perfil: 'INSTRUTOR' },
            },
          },
        })
      ).id;
    }

    let hora = 5;
    /** Uma aula a N dias de hoje (cada uma num horário), com vagas e vagas ocupadas */
    async function aula(
      modalidadeId: string,
      instrutorId: string,
      dias: number,
      vagas: number,
      ocupadas: number,
      cancelada = false,
    ) {
      hora++;
      const sala = await prisma.sala.create({
        data: { unidadeId, nome: `Sala ${hora}`, capacidade: 30 },
      });
      const inicio = new Date(
        `${somarDias(hoje, dias)}T${String(hora).padStart(2, '0')}:00:00-03:00`,
      );
      await prisma.aula.create({
        data: {
          modalidadeId,
          instrutorId,
          salaId: sala.id,
          vagas,
          vagasOcupadas: ocupadas,
          inicio,
          fim: new Date(inicio.getTime() + 50 * 60_000),
          canceladaEm: cancelada ? new Date() : null,
        },
      });
    }

    it('média de (ocupadas ÷ vagas) das aulas que JÁ aconteceram, por modalidade e por instrutor', async () => {
      hora = 5;
      const spinning = (
        await prisma.modalidade.create({ data: { nome: 'Spinning', nivel: 'INICIANTE' } })
      ).id;
      const yoga = (await prisma.modalidade.create({ data: { nome: 'Yoga', nivel: 'INICIANTE' } }))
        .id;
      const ana = await instrutor('Ana');
      const bruno = await instrutor('Bruno');

      await aula(spinning, ana, -1, 20, 20); // 100%
      await aula(spinning, bruno, -2, 20, 10); // 50%
      await aula(yoga, ana, -3, 10, 2); // 20%
      await aula(yoga, bruno, -4, 10, 10, true); // cancelada: não conta
      await aula(yoga, bruno, 2, 10, 10); // ainda não aconteceu: não conta
      await aula(spinning, ana, -45, 20, 0); // fora dos 30 dias

      const res = await get('/relatorios/ocupacao');

      expect(res.status).toBe(200);
      const { porModalidade, porInstrutor } = ocupacaoSchema.parse(res.body);
      expect(
        porModalidade.map(({ nome, aulas, ocupacaoMedia }) => ({ nome, aulas, ocupacaoMedia })),
      ).toEqual([
        { nome: 'Spinning', aulas: 2, ocupacaoMedia: 0.75 },
        { nome: 'Yoga', aulas: 1, ocupacaoMedia: 0.2 },
      ]);
      // Ana: (100% + 20%) ÷ 2 = 60%; Bruno: 50%
      expect(
        porInstrutor.map(({ nome, aulas, ocupacaoMedia }) => ({ nome, aulas, ocupacaoMedia })),
      ).toEqual([
        { nome: 'Ana', aulas: 2, ocupacaoMedia: 0.6 },
        { nome: 'Bruno', aulas: 1, ocupacaoMedia: 0.5 },
      ]);
    });

    it('sem aulas no período: listas vazias · período inválido: 400 · não admin: 403', async () => {
      expect(ocupacaoSchema.parse((await get('/relatorios/ocupacao')).body)).toEqual({
        porModalidade: [],
        porInstrutor: [],
      });
      expect((await get('/relatorios/ocupacao?dias=999')).status).toBe(400);
      expect((await get('/relatorios/ocupacao', await tokenDe(app, 'INSTRUTOR'))).status).toBe(403);
    });
  });

  describe('GET /relatorios/inadimplencia', () => {
    /** Aluno com uma assinatura no status pedido; devolve o id da assinatura */
    async function assinante(status: 'ATIVA' | 'SUSPENSA' | 'CANCELADA' | 'PENDENTE') {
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
              formaPagamento: 'BOLETO',
              status,
              inicio: new Date(somarDias(hoje, -90)),
              fim: new Date(somarDias(hoje, 275)),
            },
          },
        },
        include: { assinaturas: true },
      });
      return aluno.assinaturas[0]!.id;
    }

    const mensalidade = (
      assinaturaId: string,
      vencimento: string,
      valorOriginalCentavos: number,
      status: 'ABERTA' | 'PAGA' = 'ABERTA',
    ) =>
      prisma.mensalidade.create({
        data: { assinaturaId, vencimento: new Date(vencimento), valorOriginalCentavos, status },
      });

    it('soma o que está vencido e em aberto, e calcula o % de alunos suspensos', async () => {
      const ativa1 = await assinante('ATIVA');
      await assinante('ATIVA');
      await assinante('ATIVA');
      const suspensa = await assinante('SUSPENSA');
      await assinante('CANCELADA'); // fora da base do percentual
      await assinante('PENDENTE'); // fora da base do percentual

      await mensalidade(suspensa, somarDias(hoje, -15), 14990); // vencida e aberta
      await mensalidade(suspensa, somarDias(hoje, -45), 14990); // vencida e aberta
      await mensalidade(ativa1, somarDias(hoje, -1), 9990); // venceu ontem: conta
      await mensalidade(ativa1, hoje, 9990); // vence hoje: ainda não está atrasada
      await mensalidade(ativa1, somarDias(hoje, -30), 9990, 'PAGA'); // paga: não conta

      const res = await get('/relatorios/inadimplencia');

      expect(res.status).toBe(200);
      expect(inadimplenciaSchema.parse(res.body)).toEqual({
        valorEmAbertoCentavos: 14990 + 14990 + 9990,
        mensalidadesVencidas: 3,
        alunosComAssinatura: 4,
        alunosSuspensos: 1,
        percentualSuspensos: 25,
      });
    });

    it('percentual com uma casa decimal; sem ninguém: tudo zero', async () => {
      expect(inadimplenciaSchema.parse((await get('/relatorios/inadimplencia')).body)).toEqual({
        valorEmAbertoCentavos: 0,
        mensalidadesVencidas: 0,
        alunosComAssinatura: 0,
        alunosSuspensos: 0,
        percentualSuspensos: 0,
      });

      await assinante('SUSPENSA');
      await assinante('ATIVA');
      await assinante('ATIVA');
      const { percentualSuspensos } = inadimplenciaSchema.parse(
        (await get('/relatorios/inadimplencia')).body,
      );
      expect(percentualSuspensos).toBe(33.3); // 1 de 3
    });

    it('quem não é admin: 403', async () => {
      expect((await get('/relatorios/inadimplencia', await tokenDe(app, 'RECEPCAO'))).status).toBe(
        403,
      );
    });
  });
});
