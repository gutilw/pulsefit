import type { INestApplication } from '@nestjs/common';
import { evolucaoCargaSchema, exercicioSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('Relatórios: evolução de carga do aluno', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let instrutorId: string;
  let supino: string;
  let agachamento: string;
  let contador = 0;

  const hoje = hojeEmBrasilia();
  const http = () => request(app.getHttpServer());
  const get = (caminho: string, token: string) =>
    http().get(caminho).set('Authorization', `Bearer ${token}`);

  async function criarAluno() {
    contador++;
    const aluno = await prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: { create: { email: `a${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' } },
      },
      include: { usuario: true },
    });
    return { id: aluno.id, token: await app.get(TokenService).gerarAccessToken(aluno.usuario) };
  }

  /** Uma versão de ficha com os exercícios pedidos; devolve o id da versão e de cada item */
  async function versao(alunoId: string, numero: number, exercicioIds: string[]) {
    const ficha =
      (await prisma.fichaTreino.findFirst({ where: { alunoId } })) ??
      (await prisma.fichaTreino.create({ data: { alunoId, instrutorId, nome: 'Treino A' } }));
    const v = await prisma.fichaVersao.create({
      data: {
        fichaId: ficha.id,
        numero,
        validaAte: new Date(somarDias(hoje, 30)),
        itens: {
          create: exercicioIds.map((exercicioId, i) => ({
            ordem: i + 1,
            exercicioId,
            series: 3,
            repeticoes: 10,
            descansoSegundos: 60,
          })),
        },
      },
      include: { itens: { orderBy: { ordem: 'asc' } } },
    });
    return { id: v.id, itens: v.itens.map((i) => i.id) };
  }

  /** Um treino feito num dia e hora de Brasília, com as séries [itemId, carga, repetições] */
  async function treino(
    alunoId: string,
    versaoId: string,
    dia: string,
    hora: string,
    series: [string, number, number][],
  ) {
    await prisma.execucaoTreino.create({
      data: {
        clientId: randomUUID(),
        alunoId,
        versaoId,
        feitoEm: new Date(`${dia}T${hora}:00-03:00`),
        series: {
          create: series.map(([itemId, cargaKg, repeticoes], i) => ({
            itemId,
            numero: i + 1,
            cargaKg,
            repeticoes,
          })),
        },
      },
    });
  }

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    instrutorId = (
      await prisma.instrutor.create({
        data: {
          nome: 'Carla',
          cpf: '99999999999',
          cref: 'CREF-1',
          usuario: { create: { email: 'carla@pulsefit.dev', senhaHash: 'x', perfil: 'INSTRUTOR' } },
        },
      })
    ).id;
    supino = (await prisma.exercicio.create({ data: { nome: 'Supino', grupoMuscular: 'Peito' } }))
      .id;
    agachamento = (
      await prisma.exercicio.create({ data: { nome: 'Agachamento', grupoMuscular: 'Pernas' } })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  /** Um aluno com 3 dias de supino (em 2 versões da ficha), agachamento e um colega */
  async function cenario() {
    const ana = await criarAluno();
    const v1 = await versao(ana.id, 1, [supino, agachamento]);
    const v2 = await versao(ana.id, 2, [supino]); // o instrutor mudou a ficha

    const dia1 = somarDias(hoje, -10);
    const dia2 = somarDias(hoje, -5);
    const dia3 = somarDias(hoje, -2);
    await treino(ana.id, v1.id, dia1, '19:00', [
      [v1.itens[0]!, 40, 10],
      [v1.itens[0]!, 42.5, 8], // a maior do dia 1
      [v1.itens[1]!, 80, 10], // agachamento: outro gráfico
    ]);
    await treino(ana.id, v2.id, dia2, '07:30', [
      [v2.itens[0]!, 45, 6],
      [v2.itens[0]!, 45, 8], // empate na carga: vale a de mais repetições
    ]);
    await treino(ana.id, v2.id, dia3, '23:30', [[v2.itens[0]!, 47.5, 5]]); // 23h30 de Brasília

    const beto = await criarAluno(); // colega: não pode aparecer no gráfico da Ana
    const vBeto = await versao(beto.id, 1, [supino]);
    await treino(beto.id, vBeto.id, dia1, '19:00', [[vBeto.itens[0]!, 100, 10]]);

    return { ana, beto, dia1, dia2, dia3 };
  }

  describe('GET /relatorios/evolucao-carga', () => {
    it('o aluno vê a MAIOR carga de cada dia, em ordem, juntando todas as versões da ficha', async () => {
      const { ana, dia1, dia2, dia3 } = await cenario();

      const res = await get(`/relatorios/evolucao-carga?exercicioId=${supino}`, ana.token);

      expect(res.status).toBe(200);
      const evolucao = evolucaoCargaSchema.parse(res.body);
      expect(evolucao.exercicio).toMatchObject({ id: supino, nome: 'Supino' });
      expect(evolucao.pontos).toEqual([
        { dia: dia1, cargaMaximaKg: 42.5, repeticoes: 8 },
        { dia: dia2, cargaMaximaKg: 45, repeticoes: 8 },
        { dia: dia3, cargaMaximaKg: 47.5, repeticoes: 5 },
      ]);
    });

    it('o aluno só vê os PRÓPRIOS treinos, mesmo se pedir o de outra pessoa', async () => {
      const { ana, beto } = await cenario();

      const res = await get(
        `/relatorios/evolucao-carga?exercicioId=${supino}&alunoId=${beto.id}`,
        ana.token,
      );

      const { pontos } = evolucaoCargaSchema.parse(res.body);
      expect(pontos.map((p) => p.cargaMaximaKg)).toEqual([42.5, 45, 47.5]); // os da Ana
    });

    it('instrutor e admin escolhem o aluno (alunoId é obrigatório para eles)', async () => {
      const { beto } = await cenario();
      const tokenInstrutor = await tokenDe(app, 'INSTRUTOR');

      const res = await get(
        `/relatorios/evolucao-carga?exercicioId=${supino}&alunoId=${beto.id}`,
        tokenInstrutor,
      );
      expect(evolucaoCargaSchema.parse(res.body).pontos).toHaveLength(1);

      const semAluno = await get(
        `/relatorios/evolucao-carga?exercicioId=${supino}`,
        tokenInstrutor,
      );
      expect(semAluno.status).toBe(400);

      const admin = await get(
        `/relatorios/evolucao-carga?exercicioId=${supino}&alunoId=${beto.id}`,
        await tokenDe(app, 'ADMIN'),
      );
      expect(admin.status).toBe(200);
    });

    it('exercício sem treinos: lista vazia · exercício que não existe: 404 · recepção: 403', async () => {
      const { ana } = await cenario();
      const outro = (
        await prisma.exercicio.create({ data: { nome: 'Remada', grupoMuscular: 'Costas' } })
      ).id;

      const vazio = await get(`/relatorios/evolucao-carga?exercicioId=${outro}`, ana.token);
      expect(evolucaoCargaSchema.parse(vazio.body).pontos).toEqual([]);

      const naoExiste = await get(
        `/relatorios/evolucao-carga?exercicioId=${randomUUID()}`,
        ana.token,
      );
      expect(naoExiste.status).toBe(404);

      const recepcao = await get(
        `/relatorios/evolucao-carga?exercicioId=${supino}&alunoId=${ana.id}`,
        await tokenDe(app, 'RECEPCAO'),
      );
      expect(recepcao.status).toBe(403);
    });
  });

  describe('GET /relatorios/exercicios-feitos', () => {
    it('lista, em ordem alfabética, os exercícios em que o aluno já registrou séries', async () => {
      const { ana, beto } = await cenario();

      const daAna = exercicioSchema
        .array()
        .parse((await get('/relatorios/exercicios-feitos', ana.token)).body);
      expect(daAna.map((e) => e.nome)).toEqual(['Agachamento', 'Supino']);

      const doBetoPeloInstrutor = exercicioSchema
        .array()
        .parse(
          (
            await get(
              `/relatorios/exercicios-feitos?alunoId=${beto.id}`,
              await tokenDe(app, 'INSTRUTOR'),
            )
          ).body,
        );
      expect(doBetoPeloInstrutor.map((e) => e.nome)).toEqual(['Supino']);
    });
  });
});
