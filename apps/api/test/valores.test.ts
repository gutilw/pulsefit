import type { INestApplication } from '@nestjs/common';
import { valorSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConfigValoresService } from '../src/financeiro/config-valores.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('Valores com histórico (taxa de matrícula)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;

  const hoje = hojeEmBrasilia();
  const http = () => request(app.getHttpServer());
  const reajustar = (corpo: object, token = tokenAdmin) =>
    http().post('/financeiro/valores').set('Authorization', `Bearer ${token}`).send(corpo);
  const historico = (token = tokenAdmin) =>
    http().get('/financeiro/valores').set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    tokenAdmin = await tokenDe(app, 'ADMIN');
    await prisma.configValor.create({
      data: { chave: 'TAXA_MATRICULA', valorCentavos: 9990, vigenteDesde: new Date('2026-01-01') },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET: o histórico do mais novo para o mais antigo, marcando o que vale hoje', async () => {
    await prisma.configValor.create({
      data: {
        chave: 'TAXA_MATRICULA',
        valorCentavos: 12990,
        vigenteDesde: new Date(somarDias(hoje, 10)), // reajuste já agendado
      },
    });

    const res = await historico();

    expect(res.status).toBe(200);
    const valores = valorSchema.array().parse(res.body);
    expect(
      valores.map(({ valorCentavos, vigenteDesde, vigenteAgora }) => ({
        valorCentavos,
        vigenteDesde,
        vigenteAgora,
      })),
    ).toEqual([
      { valorCentavos: 12990, vigenteDesde: somarDias(hoje, 10), vigenteAgora: false },
      { valorCentavos: 9990, vigenteDesde: '2026-01-01', vigenteAgora: true },
    ]);
  });

  it('POST: agenda um reajuste; o valor antigo continua valendo até a data', async () => {
    const res = await reajustar({
      chave: 'TAXA_MATRICULA',
      valorCentavos: 11990,
      vigenteDesde: somarDias(hoje, 30),
    });

    expect(res.status).toBe(201);
    expect(valorSchema.parse(res.body)).toMatchObject({
      valorCentavos: 11990,
      vigenteAgora: false,
    });

    // Quem contratar hoje ainda paga o valor antigo; daqui a 30 dias, o novo
    const valores = app.get(ConfigValoresService);
    expect(await valores.valorVigente('TAXA_MATRICULA', hoje)).toBe(9990);
    expect(await valores.valorVigente('TAXA_MATRICULA', somarDias(hoje, 30))).toBe(11990);
  });

  it('reajuste valendo hoje: passa a ser o vigente', async () => {
    await reajustar({ chave: 'TAXA_MATRICULA', valorCentavos: 10990, vigenteDesde: hoje });

    const valores = valorSchema.array().parse((await historico()).body);
    expect(valores.find((v) => v.vigenteAgora)!.valorCentavos).toBe(10990);
  });

  it('recusa: data no passado, valor zero ou quebrado (400); dois reajustes no mesmo dia (409)', async () => {
    const recusa = async (corpo: object) =>
      (await reajustar({ chave: 'TAXA_MATRICULA', ...corpo })).status;

    expect(await recusa({ valorCentavos: 9990, vigenteDesde: somarDias(hoje, -1) })).toBe(400);
    expect(await recusa({ valorCentavos: 0, vigenteDesde: hoje })).toBe(400);
    expect(await recusa({ valorCentavos: 99.9, vigenteDesde: hoje })).toBe(400);

    expect(await recusa({ valorCentavos: 10990, vigenteDesde: somarDias(hoje, 5) })).toBe(201);
    expect(await recusa({ valorCentavos: 11990, vigenteDesde: somarDias(hoje, 5) })).toBe(409);
  });

  it('só o admin (recepção: 403)', async () => {
    const recepcao = await tokenDe(app, 'RECEPCAO');
    expect((await historico(recepcao)).status).toBe(403);
    expect(
      (await reajustar({ chave: 'TAXA_MATRICULA', valorCentavos: 1, vigenteDesde: hoje }, recepcao))
        .status,
    ).toBe(403);
  });
});
