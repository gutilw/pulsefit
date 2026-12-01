import type { INestApplication } from '@nestjs/common';
import { lotacaoSchema, meuSegredoQrSchema } from '@pulsefit/contracts';
import { conferirCodigoQr, gerarCodigoQr } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import { LotacaoService } from '../src/lotacao/lotacao.service';
import { PresencaService } from '../src/presenca/presenca.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

const UMA_HORA = 60 * 60 * 1000;

describe('QR, lotação ao vivo e robôs de presença', () => {
  let app: INestApplication;
  let prisma: PrismaService;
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
      },
      include: { usuario: true },
    });
    return { ...aluno, token: await app.get(TokenService).gerarAccessToken(aluno.usuario) };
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
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /qr/meu-segredo', () => {
    it('cria o segredo na primeira vez e devolve o MESMO depois', async () => {
      const aluno = await criarAluno();
      const pedir = () =>
        request(app.getHttpServer())
          .get('/qr/meu-segredo')
          .set('Authorization', `Bearer ${aluno.token}`);

      const primeira = await pedir();
      const segunda = await pedir();

      expect(primeira.status).toBe(200);
      expect(meuSegredoQrSchema.safeParse(primeira.body).success).toBe(true);
      expect(primeira.body.alunoId).toBe(aluno.id);
      expect(segunda.body.segredo).toBe(primeira.body.segredo);
    });

    it('o código gerado com esse segredo é aceito na conferência', async () => {
      const aluno = await criarAluno();
      const { body } = await request(app.getHttpServer())
        .get('/qr/meu-segredo')
        .set('Authorization', `Bearer ${aluno.token}`);

      const codigo = await gerarCodigoQr(body.segredo);
      expect(await conferirCodigoQr(body.segredo, codigo)).toBe(true);
    });

    it('só ALUNO: 403 para recepção', async () => {
      const res = await request(app.getHttpServer())
        .get('/qr/meu-segredo')
        .set('Authorization', `Bearer ${await tokenDe(app, 'RECEPCAO')}`);
      expect(res.status).toBe(403);
    });
  });

  describe('lotação', () => {
    it('GET /unidades/:id/lotacao conta só quem está dentro (sem saída)', async () => {
      const [a, b] = [await criarAluno(), await criarAluno()];
      await prisma.checkin.create({ data: { alunoId: a.id, unidadeId } });
      // entrada e saída com horários explícitos: não depende do relógio do banco x do servidor
      await prisma.checkin.create({
        data: {
          alunoId: b.id,
          unidadeId,
          entrada: new Date(Date.now() - 2 * UMA_HORA),
          saida: new Date(Date.now() - UMA_HORA),
        },
      });

      const res = await request(app.getHttpServer())
        .get(`/unidades/${unidadeId}/lotacao`)
        .set('Authorization', `Bearer ${await tokenDe(app, 'RECEPCAO')}`);

      expect(res.status).toBe(200);
      expect(lotacaoSchema.safeParse(res.body).success).toBe(true);
      expect(res.body).toEqual({ unidadeId, lotacao: 1, capacidadeMaxima: 120 });
    });

    it('aluno não vê a lotação: 403', async () => {
      const aluno = await criarAluno();
      const res = await request(app.getHttpServer())
        .get(`/unidades/${unidadeId}/lotacao`)
        .set('Authorization', `Bearer ${aluno.token}`);
      expect(res.status).toBe(403);
    });

    it('📡 SSE: manda o número de agora e depois cada mudança, AO VIVO', async () => {
      await app.listen(0);
      const porta = (app.getHttpServer().address() as { port: number }).port;
      const controle = new AbortController();
      const resposta = await fetch(
        `http://127.0.0.1:${porta}/unidades/${unidadeId}/lotacao/stream`,
        {
          headers: { Authorization: `Bearer ${await tokenDe(app, 'RECEPCAO')}` },
          signal: controle.signal,
        },
      );
      expect(resposta.headers.get('content-type')).toContain('text/event-stream');

      const leitor = resposta.body!.getReader();
      const decodificador = new TextDecoder();
      let recebido = '';
      /** Lê até chegar a N-ésima mensagem "data: {...}" */
      async function esperarMensagem(n: number) {
        while ((recebido.match(/^data: /gm) ?? []).length < n) {
          const { value } = await leitor.read();
          recebido += decodificador.decode(value);
        }
        const mensagens = [...recebido.matchAll(/^data: (.+)$/gm)];
        return JSON.parse(mensagens[n - 1]![1]!) as { lotacao: number };
      }

      expect((await esperarMensagem(1)).lotacao).toBe(0); // número de agora

      const aluno = await criarAluno();
      await prisma.checkin.create({ data: { alunoId: aluno.id, unidadeId } });
      await app.get(LotacaoService).avisarMudanca(unidadeId); // o que o check-in vai chamar

      expect((await esperarMensagem(2)).lotacao).toBe(1); // chegou sozinho! 📡
      controle.abort();
    });
  });

  describe('robô: saída automática (3h)', () => {
    it('quem entrou há mais de 3h sai sozinho, com saída = entrada + 3h', async () => {
      const [antigo, recente] = [await criarAluno(), await criarAluno()];
      const entradaAntiga = new Date(Date.now() - 4 * UMA_HORA);
      const c1 = await prisma.checkin.create({
        data: { alunoId: antigo.id, unidadeId, entrada: entradaAntiga },
      });
      const c2 = await prisma.checkin.create({
        data: { alunoId: recente.id, unidadeId, entrada: new Date(Date.now() - UMA_HORA) },
      });

      const res = await request(app.getHttpServer())
        .post('/presenca/saida-automatica')
        .set('Authorization', `Bearer ${await tokenDe(app, 'ADMIN')}`);

      expect(res.body).toEqual({ saidas: 1 });
      const saiu = await prisma.checkin.findUniqueOrThrow({ where: { id: c1.id } });
      expect(saiu.saidaAutomatica).toBe(true);
      expect(saiu.saida!.getTime() - entradaAntiga.getTime()).toBe(3 * UMA_HORA);
      expect((await prisma.checkin.findUniqueOrThrow({ where: { id: c2.id } })).saida).toBeNull();
    });
  });

  describe('robô: marcar faltas', () => {
    async function aulaQue(terminouHaHoras: number) {
      const sala = await prisma.sala.upsert({
        where: { unidadeId_nome: { unidadeId, nome: 'Sala 1' } },
        update: {},
        create: { unidadeId, nome: 'Sala 1', capacidade: 30 },
      });
      const modalidade = await prisma.modalidade.upsert({
        where: { nome: 'Spinning' },
        update: {},
        create: { nome: 'Spinning', nivel: 'INICIANTE' },
      });
      const instrutor =
        (await prisma.instrutor.findFirst()) ??
        (await prisma.instrutor.create({
          data: {
            nome: 'Ana',
            cpf: '99999999999',
            cref: 'C1',
            usuario: { create: { email: 'ana@x.dev', senhaHash: 'x', perfil: 'INSTRUTOR' } },
          },
        }));
      const fim = new Date(Date.now() - terminouHaHoras * UMA_HORA);
      return prisma.aula.create({
        data: {
          modalidadeId: modalidade.id,
          instrutorId: instrutor.id,
          salaId: sala.id,
          vagas: 10,
          vagasOcupadas: 1,
          inicio: new Date(fim.getTime() - 50 * 60_000),
          fim,
        },
      });
    }

    const marcarFaltas = async () =>
      (
        await request(app.getHttpServer())
          .post('/presenca/marcar-faltas')
          .set('Authorization', `Bearer ${await tokenDe(app, 'ADMIN')}`)
      ).body;

    it('reserva CONFIRMADA de aula que já terminou vira FALTA; PRESENTE continua PRESENTE', async () => {
      const [faltou, foi] = [await criarAluno(), await criarAluno()];
      const aula = await aulaQue(1);
      const r1 = await prisma.reserva.create({
        data: { aulaId: aula.id, alunoId: faltou.id, status: 'CONFIRMADA' },
      });
      const r2 = await prisma.reserva.create({
        data: { aulaId: aula.id, alunoId: foi.id, status: 'PRESENTE' },
      });

      expect(await marcarFaltas()).toEqual({ faltas: 1, bloqueados: 0 });
      expect((await prisma.reserva.findUniqueOrThrow({ where: { id: r1.id } })).status).toBe(
        'FALTA',
      );
      expect((await prisma.reserva.findUniqueOrThrow({ where: { id: r2.id } })).status).toBe(
        'PRESENTE',
      );
    });

    it('aula que ainda não terminou: não mexe', async () => {
      const aluno = await criarAluno();
      const aula = await aulaQue(-1); // termina daqui a 1h
      await prisma.reserva.create({
        data: { aulaId: aula.id, alunoId: aluno.id, status: 'CONFIRMADA' },
      });

      expect(await marcarFaltas()).toEqual({ faltas: 0, bloqueados: 0 });
    });

    it('🚫 a 3ª falta em 30 dias bloqueia o aluno por 7 dias', async () => {
      const aluno = await criarAluno();
      for (const horas of [1, 3, 5]) {
        const aula = await aulaQue(horas);
        await prisma.reserva.create({
          data: { aulaId: aula.id, alunoId: aluno.id, status: 'CONFIRMADA' },
        });
      }

      expect(await marcarFaltas()).toEqual({ faltas: 3, bloqueados: 1 });
      const bloqueado = await prisma.aluno.findUniqueOrThrow({ where: { id: aluno.id } });
      const seteDias = Date.now() + 7 * 24 * UMA_HORA;
      expect(Math.abs(bloqueado.bloqueadoAte!.getTime() - seteDias)).toBeLessThan(60_000);
    });

    it('rodar de novo não marca nada (pode rodar quantas vezes quiser)', async () => {
      const aluno = await criarAluno();
      const aula = await aulaQue(1);
      await prisma.reserva.create({
        data: { aulaId: aula.id, alunoId: aluno.id, status: 'CONFIRMADA' },
      });

      await marcarFaltas();
      expect(await marcarFaltas()).toEqual({ faltas: 0, bloqueados: 0 });
    });
  });

  it('robôs: só ADMIN dispara', async () => {
    const res = await request(app.getHttpServer())
      .post('/presenca/marcar-faltas')
      .set('Authorization', `Bearer ${await tokenDe(app, 'RECEPCAO')}`);
    expect(res.status).toBe(403);
    // e o serviço existe para o robô agendado usar
    expect(app.get(PresencaService)).toBeDefined();
  });
});
