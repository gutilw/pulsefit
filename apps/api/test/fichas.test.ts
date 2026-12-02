import type { INestApplication } from '@nestjs/common';
import { fichaSchema, type Ficha } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco } from './criar-app';

describe('Fichas de treino', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let instrutor: { id: string; token: string };
  let aluno: { id: string; token: string };
  let supino: string;
  let agachamento: string;
  let contador = 0;

  const dia = (n: number) => somarDias(hojeEmBrasilia(), n);
  const http = () => request(app.getHttpServer());

  async function criarInstrutor() {
    contador++;
    const i = await prisma.instrutor.create({
      data: {
        nome: `Instrutor ${contador}`,
        cpf: String(contador).padStart(11, '9'),
        cref: `00000${contador}-G/SP`,
        usuario: {
          create: { email: `i${contador}@email.com`, senhaHash: 'x', perfil: 'INSTRUTOR' },
        },
      },
      include: { usuario: true },
    });
    return { id: i.id, token: await app.get(TokenService).gerarAccessToken(i.usuario) };
  }

  async function criarAluno() {
    contador++;
    const a = await prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: { create: { email: `a${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' } },
      },
      include: { usuario: true },
    });
    return { id: a.id, token: await app.get(TokenService).gerarAccessToken(a.usuario) };
  }

  /** Uma ficha válida, pronta para mandar (dá para trocar qualquer campo) */
  const umaFicha = (mudancas: Record<string, unknown> = {}) => ({
    alunoId: aluno.id,
    nome: 'Treino A',
    validaAte: dia(30),
    itens: [
      { exercicioId: supino, series: 3, repeticoes: 10, cargaKg: 40, descansoSegundos: 90 },
      { exercicioId: agachamento, series: 4, repeticoes: 8, descansoSegundos: 120 },
    ],
    ...mudancas,
  });

  const criarFicha = (corpo: object, token = instrutor.token) =>
    http().post('/fichas').set('Authorization', `Bearer ${token}`).send(corpo);

  const novaVersao = (fichaId: string, corpo: object, token = instrutor.token) =>
    http().post(`/fichas/${fichaId}/versoes`).set('Authorization', `Bearer ${token}`).send(corpo);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    instrutor = await criarInstrutor();
    aluno = await criarAluno();
    supino = (await prisma.exercicio.create({ data: { nome: 'Supino', grupoMuscular: 'Peito' } }))
      .id;
    agachamento = (
      await prisma.exercicio.create({ data: { nome: 'Agachamento', grupoMuscular: 'Pernas' } })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /fichas (instrutor cria)', () => {
    it('cria a ficha já com a versão 1 e os exercícios na ordem enviada', async () => {
      const res = await criarFicha(umaFicha({ observacoes: 'Aquecer antes' }));

      expect(res.status).toBe(201);
      const ficha = fichaSchema.parse(res.body);
      expect(ficha).toMatchObject({
        alunoId: aluno.id,
        nome: 'Treino A',
        instrutor: { id: instrutor.id, nome: 'Instrutor 1' },
        versao: { numero: 1, validaAte: dia(30), observacoes: 'Aquecer antes' },
      });
      expect(ficha.versao.itens).toMatchObject([
        { ordem: 1, exercicio: { nome: 'Supino' }, series: 3, repeticoes: 10, cargaKg: 40 },
        { ordem: 2, exercicio: { nome: 'Agachamento' }, series: 4, cargaKg: null },
      ]);
    });

    it('só instrutor cria ficha (aluno: 403)', async () => {
      const res = await criarFicha(umaFicha(), aluno.token);
      expect(res.status).toBe(403);
    });

    it('validade no passado: 400', async () => {
      const res = await criarFicha(umaFicha({ validaAte: dia(-1) }));
      expect(res.status).toBe(400);
    });

    it('ficha sem exercícios: 400', async () => {
      const res = await criarFicha(umaFicha({ itens: [] }));
      expect(res.status).toBe(400);
    });

    it('aluno ou exercício que não existe: 404', async () => {
      const semAluno = await criarFicha(umaFicha({ alunoId: crypto.randomUUID() }));
      expect(semAluno.status).toBe(404);

      const semExercicio = await criarFicha(
        umaFicha({
          itens: [
            { exercicioId: crypto.randomUUID(), series: 3, repeticoes: 10, descansoSegundos: 60 },
          ],
        }),
      );
      expect(semExercicio.status).toBe(404);
    });
  });

  describe('POST /fichas/:id/versoes (instrutor edita)', () => {
    it('editar cria a versão 2 e a versão 1 continua intacta no banco', async () => {
      const v1 = (await criarFicha(umaFicha())).body as Ficha;

      const res = await novaVersao(v1.id, {
        validaAte: dia(60),
        itens: [
          { exercicioId: supino, series: 4, repeticoes: 8, cargaKg: 45, descansoSegundos: 90 },
        ],
      });

      expect(res.status).toBe(201);
      const ficha = fichaSchema.parse(res.body);
      expect(ficha.id).toBe(v1.id);
      expect(ficha.versao.numero).toBe(2);
      expect(ficha.versao.itens).toMatchObject([
        { ordem: 1, series: 4, repeticoes: 8, cargaKg: 45 },
      ]);

      // A versão 1 não foi tocada: quem treinou com ela (mesmo offline) não perde nada
      const antiga = await prisma.fichaVersao.findUniqueOrThrow({
        where: { id: v1.versao.id },
        include: { itens: { orderBy: { ordem: 'asc' } } },
      });
      expect(antiga.numero).toBe(1);
      expect(antiga.itens).toHaveLength(2);
      expect(antiga.itens[0]).toMatchObject({ series: 3, repeticoes: 10, cargaKg: 40 });
    });

    it('dois instrutores editando ao mesmo tempo: as duas edições viram versões (2 e 3)', async () => {
      const ficha = (await criarFicha(umaFicha())).body as Ficha;
      const outro = await criarInstrutor();
      const edicao = {
        validaAte: dia(30),
        itens: [{ exercicioId: supino, series: 3, repeticoes: 12, descansoSegundos: 60 }],
      };

      const respostas = await Promise.all([
        novaVersao(ficha.id, edicao),
        novaVersao(ficha.id, edicao, outro.token),
      ]);

      expect(respostas.map((r) => r.status)).toEqual([201, 201]);
      const numeros = respostas.map((r) => (r.body as Ficha).versao.numero).sort();
      expect(numeros).toEqual([2, 3]);
    });

    it('ficha que não existe: 404 · aluno não edita: 403', async () => {
      const edicao = { validaAte: dia(30), itens: umaFicha().itens };
      expect((await novaVersao(crypto.randomUUID(), edicao)).status).toBe(404);

      const ficha = (await criarFicha(umaFicha())).body as Ficha;
      expect((await novaVersao(ficha.id, edicao, aluno.token)).status).toBe(403);
    });
  });

  describe('GET /fichas/minhas (aluno)', () => {
    it('mostra só as fichas DELE, válidas, sempre com a versão mais recente', async () => {
      const outroAluno = await criarAluno();
      const treinoA = (await criarFicha(umaFicha({ nome: 'Treino A' }))).body as Ficha;
      await novaVersao(treinoA.id, {
        validaAte: dia(10),
        itens: [{ exercicioId: agachamento, series: 5, repeticoes: 5, descansoSegundos: 180 }],
      });
      await criarFicha(umaFicha({ nome: 'Treino B' }));
      await criarFicha(umaFicha({ nome: 'De outro aluno', alunoId: outroAluno.id }));

      // Uma ficha vencida (criada direto no banco, porque a API não aceita validade no passado)
      await prisma.fichaTreino.create({
        data: {
          alunoId: aluno.id,
          instrutorId: instrutor.id,
          nome: 'Vencida',
          versoes: { create: { numero: 1, validaAte: new Date(dia(-1)) } },
        },
      });

      const res = await http().get('/fichas/minhas').set('Authorization', `Bearer ${aluno.token}`);

      expect(res.status).toBe(200);
      const fichas = fichaSchema.array().parse(res.body);
      expect(fichas.map((f) => f.nome)).toEqual(['Treino A', 'Treino B']);
      expect(fichas[0]!.versao).toMatchObject({ numero: 2, itens: [{ series: 5, repeticoes: 5 }] });
    });

    it('instrutor não usa esta rota: 403', async () => {
      const res = await http()
        .get('/fichas/minhas')
        .set('Authorization', `Bearer ${instrutor.token}`);
      expect(res.status).toBe(403);
    });
  });

  describe('GET /fichas?alunoId= (instrutor vê as fichas de um aluno)', () => {
    it('lista todas, inclusive as vencidas, com a versão mais recente', async () => {
      await criarFicha(umaFicha({ nome: 'Treino B' }));
      await prisma.fichaTreino.create({
        data: {
          alunoId: aluno.id,
          instrutorId: instrutor.id,
          nome: 'Antiga',
          versoes: { create: { numero: 1, validaAte: new Date(dia(-5)) } },
        },
      });

      const res = await http()
        .get(`/fichas?alunoId=${aluno.id}`)
        .set('Authorization', `Bearer ${instrutor.token}`);

      expect(res.status).toBe(200);
      const fichas = fichaSchema.array().parse(res.body);
      expect(fichas.map((f) => f.nome)).toEqual(['Antiga', 'Treino B']);
    });

    it('aluno não lista fichas de ninguém por aqui: 403', async () => {
      const res = await http()
        .get(`/fichas?alunoId=${aluno.id}`)
        .set('Authorization', `Bearer ${aluno.token}`);
      expect(res.status).toBe(403);
    });
  });
});
