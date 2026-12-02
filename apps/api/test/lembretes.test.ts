import type { INestApplication } from '@nestjs/common';
import type { AvisoPush } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LembretesService } from '../src/lembretes/lembretes.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { EnviadorPush } from '../src/push/enviador-push';
import { criarApp, limparBanco } from './criar-app';

const UM_MINUTO = 60_000;

describe('Lembretes por push (robôs)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let lembretes: LembretesService;
  let modalidadeId: string;
  let aulasCriadas = 0;
  let unidadeId: string;
  let planoId: string;
  let contador = 0;
  let enviados: { endpoint: string; aviso: AvisoPush }[];

  /** Aluno com um aparelho inscrito no push e uma assinatura ATIVA */
  async function criarAluno() {
    contador++;
    return prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: String(contador).padStart(11, '0'),
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: {
          create: {
            email: `a${contador}@email.com`,
            senhaHash: 'x',
            perfil: 'ALUNO',
            inscricoesPush: {
              create: { endpoint: `https://push.exemplo/${contador}`, p256dh: 'p', auth: 'a' },
            },
          },
        },
        assinaturas: {
          create: {
            planoId,
            unidadeId,
            formaPagamento: 'PIX',
            status: 'ATIVA',
            inicio: new Date(hojeEmBrasilia()),
            fim: new Date(somarDias(hojeEmBrasilia(), 365)),
          },
        },
      },
      include: { assinaturas: true },
    });
  }

  /** Uma aula que começa daqui a `minutos`, com reserva do aluno no status pedido */
  async function aulaComReserva(
    alunoId: string,
    minutos: number,
    status: 'CONFIRMADA' | 'ESPERA' | 'CANCELADA' = 'CONFIRMADA',
    extra: { canceladaEm?: Date } = {},
  ) {
    // Aqui o horário importa (daqui a X minutos), então as aulas podem se sobrepor.
    // O banco não deixa sala nem instrutor em duas aulas ao mesmo tempo: cada aula ganha os seus.
    aulasCriadas++;
    const sala = await prisma.sala.create({
      data: { unidadeId, nome: `Sala ${aulasCriadas}`, capacidade: 20 },
    });
    const instrutor = await prisma.instrutor.create({
      data: {
        nome: `Instrutor ${aulasCriadas}`,
        cpf: String(aulasCriadas).padStart(11, '9'),
        cref: `CREF-${aulasCriadas}`,
        usuario: {
          create: { email: `i${aulasCriadas}@pulsefit.dev`, senhaHash: 'x', perfil: 'INSTRUTOR' },
        },
      },
    });
    const inicio = new Date(Date.now() + minutos * UM_MINUTO);
    const aula = await prisma.aula.create({
      data: {
        modalidadeId,
        instrutorId: instrutor.id,
        salaId: sala.id,
        vagas: 10,
        inicio,
        fim: new Date(inicio.getTime() + 20 * UM_MINUTO),
        ...extra,
      },
    });
    return prisma.reserva.create({ data: { aulaId: aula.id, alunoId, status } });
  }

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
    lembretes = app.get(LembretesService);
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    unidadeId = (
      await prisma.unidade.create({
        data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
      })
    ).id;
    aulasCriadas = 0;
    modalidadeId = (await prisma.modalidade.create({ data: { nome: 'Yoga', nivel: 'INICIANTE' } }))
      .id;
    planoId = (
      await prisma.plano.create({
        data: { nome: 'Black', valorMensalCentavos: 14990, duracaoMeses: 12 },
      })
    ).id;

    enviados = [];
    vi.spyOn(app.get(EnviadorPush), 'enviar').mockImplementation(async (destino, aviso) => {
      enviados.push({ endpoint: destino.endpoint, aviso });
      return 'ENTREGUE';
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('lembrete de aula (~1h antes)', () => {
    it('avisa quem tem vaga numa aula que começa daqui a 30–60 min', async () => {
      const aluno = await criarAluno();
      await aulaComReserva(aluno.id, 45);

      expect(await lembretes.lembrarAulas()).toEqual({ enviados: 1 });
      expect(enviados).toHaveLength(1);
      expect(enviados[0]!.aviso.titulo).toContain('Yoga');
      expect(enviados[0]!.aviso.url).toBe('/meu-qr');
    });

    it('NÃO avisa: aula longe (2h), já começando (10 min), na fila ou cancelada', async () => {
      const aluno = await criarAluno();
      await aulaComReserva(aluno.id, 120);
      await aulaComReserva(aluno.id, 10);
      await aulaComReserva(aluno.id, 45, 'ESPERA');
      await aulaComReserva(aluno.id, 46, 'CANCELADA');
      await aulaComReserva(aluno.id, 47, 'CONFIRMADA', { canceladaEm: new Date() });

      expect(await lembretes.lembrarAulas()).toEqual({ enviados: 0 });
      expect(enviados).toHaveLength(0);
    });

    it('cada lembrete sai UMA vez só, mesmo com o robô rodando de novo', async () => {
      const aluno = await criarAluno();
      const reserva = await aulaComReserva(aluno.id, 45);

      await lembretes.lembrarAulas();
      await lembretes.lembrarAulas();

      expect(enviados).toHaveLength(1);
      const marcada = await prisma.reserva.findUniqueOrThrow({ where: { id: reserva.id } });
      expect(marcada.lembreteEnviadoEm).not.toBeNull();
    });

    it('duas rodadas ao mesmo tempo (duas cópias da API): ainda assim, um lembrete só', async () => {
      const aluno = await criarAluno();
      await aulaComReserva(aluno.id, 45);

      await Promise.all([lembretes.lembrarAulas(), lembretes.lembrarAulas()]);

      expect(enviados).toHaveLength(1);
    });
  });

  describe('lembrete de mensalidade (vence hoje ou amanhã)', () => {
    async function mensalidade(
      assinaturaId: string,
      vencimento: string,
      status: 'ABERTA' | 'PAGA' = 'ABERTA',
    ) {
      return prisma.mensalidade.create({
        data: {
          assinaturaId,
          vencimento: new Date(vencimento),
          valorOriginalCentavos: 14990,
          status,
        },
      });
    }

    it('avisa as que vencem hoje e amanhã; não as de depois de amanhã, nem as pagas', async () => {
      const hoje = hojeEmBrasilia();
      const [a1, a2, a3, a4] = [
        await criarAluno(),
        await criarAluno(),
        await criarAluno(),
        await criarAluno(),
      ];
      await mensalidade(a1.assinaturas[0]!.id, hoje);
      await mensalidade(a2.assinaturas[0]!.id, somarDias(hoje, 1));
      await mensalidade(a3.assinaturas[0]!.id, somarDias(hoje, 2));
      await mensalidade(a4.assinaturas[0]!.id, somarDias(hoje, 1), 'PAGA');

      expect(await lembretes.lembrarMensalidades()).toEqual({ enviados: 2 });

      const porAparelho = Object.fromEntries(enviados.map((e) => [e.endpoint, e.aviso]));
      expect(porAparelho['https://push.exemplo/1']!.corpo).toContain('vence HOJE');
      expect(porAparelho['https://push.exemplo/2']!.corpo).toContain('vence amanhã');
      expect(porAparelho['https://push.exemplo/2']!.url).toBe('/plano');
    });

    it('não repete o aviso da mesma mensalidade', async () => {
      const aluno = await criarAluno();
      await mensalidade(aluno.assinaturas[0]!.id, somarDias(hojeEmBrasilia(), 1));

      await lembretes.lembrarMensalidades();
      await lembretes.lembrarMensalidades();

      expect(enviados).toHaveLength(1);
    });
  });
});
