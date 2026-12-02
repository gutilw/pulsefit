import type { INestApplication } from '@nestjs/common';
import { resultadoSyncSchema, type ExecucaoEntrada } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco } from './criar-app';

describe('POST /execucoes/sync (treinos feitos offline chegando)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let instrutorId: string;
  let exercicioId: string;
  let contador = 0;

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

  /** Cria uma ficha (versão 1, 2 exercícios) para o aluno e devolve a versão com os itens */
  async function criarFicha(alunoId: string) {
    const ficha = await prisma.fichaTreino.create({
      data: {
        alunoId,
        instrutorId,
        nome: 'Treino A',
        versoes: {
          create: {
            numero: 1,
            validaAte: new Date(somarDias(hojeEmBrasilia(), 30)),
            itens: {
              create: [
                {
                  ordem: 1,
                  exercicioId,
                  series: 3,
                  repeticoes: 10,
                  cargaKg: 40,
                  descansoSegundos: 60,
                },
                { ordem: 2, exercicioId, series: 3, repeticoes: 12, descansoSegundos: 60 },
              ],
            },
          },
        },
      },
      include: { versoes: { include: { itens: { orderBy: { ordem: 'asc' } } } } },
    });
    const versao = ficha.versoes[0]!;
    return { fichaId: ficha.id, versaoId: versao.id, itens: versao.itens.map((i) => i.id) };
  }

  /** Um treino como o celular guardaria: 2 séries do 1º exercício e 1 do 2º */
  const umTreino = (
    v: { versaoId: string; itens: string[] },
    mudancas: Partial<ExecucaoEntrada> = {},
  ): ExecucaoEntrada => ({
    clientId: randomUUID(),
    versaoId: v.versaoId,
    feitoEm: new Date(Date.now() - 3 * 60 * 60_000).toISOString(), // 3 horas atrás
    series: [
      { itemId: v.itens[0]!, numero: 1, repeticoes: 10, cargaKg: 40 },
      { itemId: v.itens[0]!, numero: 2, repeticoes: 8, cargaKg: 42.5 },
      { itemId: v.itens[1]!, numero: 1, repeticoes: 12, cargaKg: 0 },
    ],
    ...mudancas,
  });

  const sync = (token: string, execucoes: ExecucaoEntrada[]) =>
    request(app.getHttpServer())
      .post('/execucoes/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ execucoes });

  /** Atalho: manda o lote e devolve só os status, na ordem */
  const statusDe = async (token: string, execucoes: ExecucaoEntrada[]) => {
    const res = await sync(token, execucoes);
    expect(res.status).toBe(200);
    return resultadoSyncSchema.parse(res.body).resultados.map((r) => r.status);
  };

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    instrutorId = (
      await prisma.instrutor.create({
        data: {
          nome: 'Instrutor',
          cpf: '99999999999',
          cref: '000001-G/SP',
          usuario: { create: { email: 'i@email.com', senhaHash: 'x', perfil: 'INSTRUTOR' } },
        },
      })
    ).id;
    exercicioId = (
      await prisma.exercicio.create({ data: { nome: 'Supino', grupoMuscular: 'Peito' } })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('salva o treino com todas as séries, guardando quando foi FEITO e quando CHEGOU', async () => {
    const aluno = await criarAluno();
    const ficha = await criarFicha(aluno.id);
    const treino = umTreino(ficha);

    const res = await sync(aluno.token, [treino]);

    expect(res.status).toBe(200);
    expect(resultadoSyncSchema.parse(res.body).resultados).toEqual([
      { clientId: treino.clientId, status: 'SALVA', motivo: null },
    ]);
    const salvo = await prisma.execucaoTreino.findUniqueOrThrow({
      where: { clientId: treino.clientId },
      include: { series: { orderBy: [{ itemId: 'asc' }, { numero: 'asc' }] } },
    });
    expect(salvo).toMatchObject({ alunoId: aluno.id, versaoId: ficha.versaoId });
    expect(salvo.feitoEm.toISOString()).toBe(treino.feitoEm);
    expect(salvo.recebidoEm.getTime()).toBeGreaterThan(salvo.feitoEm.getTime());
    expect(salvo.series).toHaveLength(3);
    expect(salvo.series.map((s) => s.cargaKg).sort()).toEqual([0, 40, 42.5]);
  });

  it('o mesmo treino enviado de novo NÃO duplica (responde JA_EXISTIA)', async () => {
    const aluno = await criarAluno();
    const treino = umTreino(await criarFicha(aluno.id));

    expect(await statusDe(aluno.token, [treino])).toEqual(['SALVA']);
    expect(await statusDe(aluno.token, [treino])).toEqual(['JA_EXISTIA']);

    expect(await prisma.execucaoTreino.count()).toBe(1);
    expect(await prisma.serieExecutada.count()).toBe(3);
  });

  it('dois envios do mesmo treino AO MESMO TEMPO: só um é salvo, o outro vira JA_EXISTIA', async () => {
    const aluno = await criarAluno();
    const treino = umTreino(await criarFicha(aluno.id));

    const [a, b] = await Promise.all([
      statusDe(aluno.token, [treino]),
      statusDe(aluno.token, [treino]),
    ]);

    expect([...a!, ...b!].sort()).toEqual(['JA_EXISTIA', 'SALVA']);
    expect(await prisma.execucaoTreino.count()).toBe(1);
  });

  it('CONFLITO: treinou offline na versão 1, o instrutor criou a versão 2 — o treino é salvo na versão 1', async () => {
    const aluno = await criarAluno();
    const v1 = await criarFicha(aluno.id);
    const treinoOffline = umTreino(v1);

    // Enquanto o aluno estava sem internet, o instrutor editou a ficha
    await prisma.fichaVersao.create({
      data: {
        fichaId: v1.fichaId,
        numero: 2,
        validaAte: new Date(somarDias(hojeEmBrasilia(), 60)),
        itens: {
          create: [{ ordem: 1, exercicioId, series: 4, repeticoes: 8, descansoSegundos: 90 }],
        },
      },
    });

    expect(await statusDe(aluno.token, [treinoOffline])).toEqual(['SALVA']);
    const salvo = await prisma.execucaoTreino.findUniqueOrThrow({
      where: { clientId: treinoOffline.clientId },
      include: { _count: { select: { series: true } } },
    });
    expect(salvo.versaoId).toBe(v1.versaoId);
    expect(salvo._count.series).toBe(3); // nenhuma série perdida
  });

  it('lote misto: o treino com problema é REJEITADO e os bons são salvos mesmo assim', async () => {
    const aluno = await criarAluno();
    const outro = await criarAluno();
    const minha = await criarFicha(aluno.id);
    const dele = await criarFicha(outro.id);

    const res = await sync(aluno.token, [umTreino(minha), umTreino(dele), umTreino(minha)]);

    const resultados = resultadoSyncSchema.parse(res.body).resultados;
    expect(resultados.map((r) => r.status)).toEqual(['SALVA', 'REJEITADA', 'SALVA']);
    expect(resultados[1]!.motivo).toMatch(/ficha/i);
    expect(await prisma.execucaoTreino.count()).toBe(2);
  });

  it('REJEITA: exercício que não é daquela versão, série repetida e data no futuro', async () => {
    const aluno = await criarAluno();
    const ficha = await criarFicha(aluno.id);
    const outraFicha = await criarFicha(aluno.id);
    const s = (itemId: string, numero: number) => ({ itemId, numero, repeticoes: 10, cargaKg: 40 });

    const status = await statusDe(aluno.token, [
      umTreino(ficha, { series: [s(outraFicha.itens[0]!, 1)] }),
      umTreino(ficha, { series: [s(ficha.itens[0]!, 1), s(ficha.itens[0]!, 1)] }),
      umTreino(ficha, { feitoEm: new Date(Date.now() + 60 * 60_000).toISOString() }),
    ]);

    expect(status).toEqual(['REJEITADA', 'REJEITADA', 'REJEITADA']);
    expect(await prisma.execucaoTreino.count()).toBe(0);
  });

  it('um clientId que já é de OUTRO aluno é rejeitado (e o treino do outro continua dele)', async () => {
    const aluno = await criarAluno();
    const outro = await criarAluno();
    const treinoDoOutro = umTreino(await criarFicha(outro.id));
    await statusDe(outro.token, [treinoDoOutro]);

    const copia = { ...umTreino(await criarFicha(aluno.id)), clientId: treinoDoOutro.clientId };
    expect(await statusDe(aluno.token, [copia])).toEqual(['REJEITADA']);

    const salvo = await prisma.execucaoTreino.findUniqueOrThrow({
      where: { clientId: treinoDoOutro.clientId },
    });
    expect(salvo.alunoId).toBe(outro.id);
  });

  it('lote vazio ou mal formado: 400 · quem não é aluno: 403', async () => {
    const aluno = await criarAluno();
    expect((await sync(aluno.token, [])).status).toBe(400);

    const ficha = await criarFicha(aluno.id);
    const semSeries = { ...umTreino(ficha), series: [] };
    expect((await sync(aluno.token, [semSeries])).status).toBe(400);

    const tokenInstrutor = await app
      .get(TokenService)
      .gerarAccessToken(
        await prisma.usuario.findUniqueOrThrow({ where: { email: 'i@email.com' } }),
      );
    expect((await sync(tokenInstrutor, [umTreino(ficha)])).status).toBe(403);
  });
});
