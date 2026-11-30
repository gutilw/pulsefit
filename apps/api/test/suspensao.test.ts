import type { INestApplication } from '@nestjs/common';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { gerarHashSenha } from '../src/auth/senha';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('suspensão por inadimplência (POST /financeiro/suspender-inadimplentes)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let planoId: string;
  let unidadeId: string;
  let contador = 0;

  const hoje = hojeEmBrasilia();
  const diasAtras = (n: number) => new Date(somarDias(hoje, -n));

  /** Cria um aluno com uma assinatura e UMA mensalidade, do jeito pedido */
  async function cenario(
    status: 'PENDENTE' | 'ATIVA' | 'SUSPENSA' | 'CANCELADA',
    mensalidade: { venceuHaDias: number; status: 'ABERTA' | 'PAGA' },
  ) {
    contador++;
    const cpfs = [
      '52998224725',
      '11144477735',
      '39053344705',
      '15350946056',
      '86288366757',
      '23100510040',
    ];
    const aluno = await prisma.aluno.create({
      data: {
        nome: `Aluno ${contador}`,
        cpf: cpfs[contador % cpfs.length]!,
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
        usuario: {
          create: { email: `aluno${contador}@email.com`, senhaHash: 'x', perfil: 'ALUNO' },
        },
      },
    });
    const assinatura = await prisma.assinatura.create({
      data: {
        alunoId: aluno.id,
        planoId,
        unidadeId,
        formaPagamento: 'BOLETO',
        status,
        inicio: diasAtras(60),
        fim: new Date(somarDias(hoje, 300)),
        mensalidades: {
          create: {
            vencimento: diasAtras(mensalidade.venceuHaDias),
            valorOriginalCentavos: 14990,
            status: mensalidade.status,
          },
        },
      },
    });
    return assinatura.id;
  }

  const statusDe = async (id: string) =>
    (await prisma.assinatura.findUniqueOrThrow({ where: { id } })).status;

  const rodarSuspensao = (token: string) =>
    request(app.getHttpServer())
      .post('/financeiro/suspender-inadimplentes')
      .set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    contador = 0;
    tokenAdmin = await tokenDe(app, 'ADMIN');
    planoId = (
      await prisma.plano.create({
        data: { nome: 'Black Anual', valorMensalCentavos: 14990, duracaoMeses: 12 },
      })
    ).id;
    unidadeId = (
      await prisma.unidade.create({
        data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('ATIVA com mensalidade aberta há 11 dias → SUSPENSA', async () => {
    const id = await cenario('ATIVA', { venceuHaDias: 11, status: 'ABERTA' });

    const res = await rodarSuspensao(tokenAdmin);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ suspensas: 1 });
    expect(await statusDe(id)).toBe('SUSPENSA');
  });

  it('ATIVA com mensalidade aberta há EXATAMENTE 10 dias → continua ATIVA', async () => {
    const id = await cenario('ATIVA', { venceuHaDias: 10, status: 'ABERTA' });

    await rodarSuspensao(tokenAdmin);
    expect(await statusDe(id)).toBe('ATIVA');
  });

  it('PENDENTE (nunca pagou) com mensalidade aberta há 11 dias → SUSPENSA', async () => {
    const id = await cenario('PENDENTE', { venceuHaDias: 11, status: 'ABERTA' });

    await rodarSuspensao(tokenAdmin);
    expect(await statusDe(id)).toBe('SUSPENSA');
  });

  it('mensalidade antiga, mas JÁ PAGA → continua ATIVA', async () => {
    const id = await cenario('ATIVA', { venceuHaDias: 40, status: 'PAGA' });

    await rodarSuspensao(tokenAdmin);
    expect(await statusDe(id)).toBe('ATIVA');
  });

  it('CANCELADA continua CANCELADA (não vira suspensa)', async () => {
    const id = await cenario('CANCELADA', { venceuHaDias: 40, status: 'ABERTA' });

    await rodarSuspensao(tokenAdmin);
    expect(await statusDe(id)).toBe('CANCELADA');
  });

  it('suspende vários de uma vez e conta direitinho', async () => {
    await cenario('ATIVA', { venceuHaDias: 11, status: 'ABERTA' });
    await cenario('ATIVA', { venceuHaDias: 30, status: 'ABERTA' });
    await cenario('PENDENTE', { venceuHaDias: 15, status: 'ABERTA' });
    await cenario('ATIVA', { venceuHaDias: 3, status: 'ABERTA' }); // ainda no prazo

    const res = await rodarSuspensao(tokenAdmin);
    expect(res.body).toEqual({ suspensas: 3 });
  });

  it('rodar de novo não muda nada (pode rodar quantas vezes quiser)', async () => {
    await cenario('ATIVA', { venceuHaDias: 11, status: 'ABERTA' });

    await rodarSuspensao(tokenAdmin);
    const segunda = await rodarSuspensao(tokenAdmin);
    expect(segunda.body).toEqual({ suspensas: 0 });
  });

  it('🔁 ciclo completo: atrasa → suspende → paga → volta a ATIVA', async () => {
    const id = await cenario('ATIVA', { venceuHaDias: 12, status: 'ABERTA' });
    const assinatura = await prisma.assinatura.findUniqueOrThrow({
      where: { id },
      include: { mensalidades: true, aluno: { include: { usuario: true } } },
    });
    await rodarSuspensao(tokenAdmin);
    expect(await statusDe(id)).toBe('SUSPENSA');

    // o próprio aluno faz login e paga
    await prisma.usuario.update({
      where: { id: assinatura.aluno.usuarioId },
      data: { senhaHash: await gerarHashSenha('senha-do-aluno') },
    });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: assinatura.aluno.usuario.email, senha: 'senha-do-aluno' });
    const pagamento = await request(app.getHttpServer())
      .post(`/mensalidades/${assinatura.mensalidades[0]!.id}/pagamento`)
      .set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(pagamento.status).toBe(200);
    expect(pagamento.body.multaCentavos).toBe(300); // pagou com multa
    expect(await statusDe(id)).toBe('ATIVA');
  });

  it('só ADMIN pode disparar: 403 para recepção', async () => {
    const res = await rodarSuspensao(await tokenDe(app, 'RECEPCAO'));
    expect(res.status).toBe(403);
  });

  it('sem login: 401', async () => {
    const res = await request(app.getHttpServer()).post('/financeiro/suspender-inadimplentes');
    expect(res.status).toBe(401);
  });
});
