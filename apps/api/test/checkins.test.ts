import type { INestApplication } from '@nestjs/common';
import { resultadoCheckinSchema } from '@pulsefit/contracts';
import {
  conteudoDoQr,
  gerarCodigoQr,
  gerarSegredoQr,
  hojeEmBrasilia,
  somarDias,
} from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

const UM_MINUTO = 60_000;

describe('POST /checkins (recepção lê o QR)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenRecepcao: string;
  let centro: string;
  let savassi: string;
  let basico: string; // só a unidade de origem
  let black: string; // todas as unidades
  let contador = 0;

  /** Cria um aluno com assinatura e segredo do QR */
  async function criarAluno(
    opcoes: { planoId?: string; status?: 'ATIVA' | 'SUSPENSA'; origem?: string } = {},
  ) {
    contador++;
    return prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        segredoQr: gerarSegredoQr(),
        usuario: { create: { email: `a${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' } },
        assinaturas: {
          create: {
            planoId: opcoes.planoId ?? basico,
            unidadeId: opcoes.origem ?? centro,
            formaPagamento: 'PIX',
            status: opcoes.status ?? 'ATIVA',
            inicio: new Date(hojeEmBrasilia()),
            fim: new Date(somarDias(hojeEmBrasilia(), 365)),
          },
        },
      },
    });
  }

  /** O texto que o celular do aluno mostraria no QR (num instante) */
  const qrDo = async (aluno: { id: string; segredoQr: string | null }, instante = new Date()) =>
    conteudoDoQr(aluno.id, await gerarCodigoQr(aluno.segredoQr!, instante));

  const checkin = (qr: string, unidadeId = centro, token = tokenRecepcao) =>
    request(app.getHttpServer())
      .post('/checkins')
      .set('Authorization', `Bearer ${token}`)
      .send({ qr, unidadeId });

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    tokenRecepcao = await tokenDe(app, 'RECEPCAO');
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
    basico = (
      await prisma.plano.create({
        data: { nome: 'Básico', valorMensalCentavos: 9990, duracaoMeses: 1 },
      })
    ).id;
    black = (
      await prisma.plano.create({
        data: {
          nome: 'Black',
          valorMensalCentavos: 14990,
          duracaoMeses: 12,
          acessoTodasUnidades: true,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('QR', () => {
    it('✅ QR válido: 201, registra a entrada e devolve a lotação', async () => {
      const aluno = await criarAluno();

      const res = await checkin(await qrDo(aluno));

      expect(res.status).toBe(201);
      expect(resultadoCheckinSchema.safeParse(res.body).success).toBe(true);
      expect(res.body).toMatchObject({
        aluno: { id: aluno.id, nome: 'Aluno 1' },
        checkin: { alunoId: aluno.id, unidadeId: centro, saida: null },
        presencas: [],
        lotacao: { unidadeId: centro, lotacao: 1, capacidadeMaxima: 120 },
      });
    });

    it('📸 QR de 2 minutos atrás (um print): 400, e nada é gravado', async () => {
      const aluno = await criarAluno();

      const res = await checkin(await qrDo(aluno, new Date(Date.now() - 2 * UM_MINUTO)));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('QR expirado. Peça para o aluno mostrar o QR de novo');
      expect(await prisma.checkin.count()).toBe(0);
    });

    it('texto que não é um QR do PulseFit: 400', async () => {
      const res = await checkin('https://site-qualquer.com');
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('QR inválido');
    });

    it('QR de aluno que não existe: 400', async () => {
      const res = await checkin('00000000-0000-4000-8000-000000000000.123456');
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('QR inválido');
    });
  });

  describe('regras (usam a SUA motivoParaRecusarCheckin)', () => {
    it('assinatura SUSPENSA: 409', async () => {
      const aluno = await criarAluno({ status: 'SUSPENSA' });
      const res = await checkin(await qrDo(aluno));
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('A assinatura do aluno não está ativa');
    });

    it('plano Básico (só o Centro) tentando entrar na Savassi: 409', async () => {
      const aluno = await criarAluno({ planoId: basico, origem: centro });
      const res = await checkin(await qrDo(aluno), savassi);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('O plano do aluno não dá acesso a esta unidade');
    });

    it('plano Black (todas as unidades) entra na Savassi: 201', async () => {
      const aluno = await criarAluno({ planoId: black, origem: centro });
      const res = await checkin(await qrDo(aluno), savassi);
      expect(res.status).toBe(201);
    });

    it('unidade lotada: 409', async () => {
      await prisma.unidade.update({ where: { id: centro }, data: { capacidadeMaxima: 1 } });
      const [dentro, chegando] = [await criarAluno(), await criarAluno()];
      await checkin(await qrDo(dentro));

      const res = await checkin(await qrDo(chegando));
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Unidade lotada (1 de 1 pessoas)');
    });

    it('check-in duas vezes sem sair: 409', async () => {
      const aluno = await criarAluno();
      await checkin(await qrDo(aluno));

      const res = await checkin(await qrDo(aluno));
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('O aluno já fez check-in e ainda não saiu');
    });
  });

  it('🏋️ confirma PRESENÇA na aula reservada que começa em até 15 min (desta unidade)', async () => {
    const aluno = await criarAluno();
    const sala = await prisma.sala.create({
      data: { unidadeId: centro, nome: 'Sala 1', capacidade: 30 },
    });
    const modalidade = await prisma.modalidade.create({
      data: { nome: 'Spinning', nivel: 'INICIANTE' },
    });
    const instrutor = await prisma.instrutor.create({
      data: {
        nome: 'Ana',
        cpf: '99999999999',
        cref: 'C1',
        usuario: { create: { email: 'ana@x.dev', senhaHash: 'x', perfil: 'INSTRUTOR' } },
      },
    });
    const aulaEm = async (minutos: number) => {
      const inicio = new Date(Date.now() + minutos * UM_MINUTO);
      return prisma.aula.create({
        data: {
          modalidadeId: modalidade.id,
          instrutorId: instrutor.id,
          salaId: sala.id,
          vagas: 10,
          vagasOcupadas: 1,
          inicio,
          fim: new Date(inicio.getTime() + 30 * UM_MINUTO),
        },
      });
    };
    const daqui10 = await aulaEm(10);
    const daqui60 = await aulaEm(60);
    const r1 = await prisma.reserva.create({
      data: { aulaId: daqui10.id, alunoId: aluno.id, status: 'CONFIRMADA' },
    });
    const r2 = await prisma.reserva.create({
      data: { aulaId: daqui60.id, alunoId: aluno.id, status: 'CONFIRMADA' },
    });

    const res = await checkin(await qrDo(aluno));

    expect(res.body.presencas).toEqual([{ aulaId: daqui10.id, modalidade: 'Spinning' }]);
    expect((await prisma.reserva.findUniqueOrThrow({ where: { id: r1.id } })).status).toBe(
      'PRESENTE',
    );
    expect((await prisma.reserva.findUniqueOrThrow({ where: { id: r2.id } })).status).toBe(
      'CONFIRMADA',
    );
  });

  it('⚡ 5 alunos AO MESMO TEMPO com 2 lugares sobrando: só 2 entram', async () => {
    await prisma.unidade.update({ where: { id: centro }, data: { capacidadeMaxima: 2 } });
    const alunos = await Promise.all(Array.from({ length: 5 }, () => criarAluno()));
    const qrs = await Promise.all(alunos.map((a) => qrDo(a)));

    const respostas = await Promise.all(qrs.map((qr) => checkin(qr)));

    expect(respostas.filter((r) => r.status === 201)).toHaveLength(2);
    expect(respostas.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await prisma.checkin.count({ where: { saida: null } })).toBe(2);
  });

  describe('POST /checkins/:id/saida', () => {
    it('registra a saída e a lotação diminui', async () => {
      const aluno = await criarAluno();
      const entrada = await checkin(await qrDo(aluno));

      const res = await request(app.getHttpServer())
        .post(`/checkins/${entrada.body.checkin.id}/saida`)
        .set('Authorization', `Bearer ${tokenRecepcao}`);

      expect(res.status).toBe(200);
      expect(res.body.checkin.saida).not.toBeNull();
      expect(res.body.lotacao.lotacao).toBe(0);
    });

    it('sair duas vezes: 409', async () => {
      const aluno = await criarAluno();
      const entrada = await checkin(await qrDo(aluno));
      const sair = () =>
        request(app.getHttpServer())
          .post(`/checkins/${entrada.body.checkin.id}/saida`)
          .set('Authorization', `Bearer ${tokenRecepcao}`);
      await sair();

      expect((await sair()).status).toBe(409);
    });
  });

  it('o ALUNO não faz o próprio check-in (é a recepção): 403', async () => {
    const res = await checkin('x', centro, await tokenDe(app, 'ALUNO'));
    expect(res.status).toBe(403);
  });
});
