import { Queue } from 'bullmq';
import { GenericContainer, type StartedTestContainer } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SuspensaoService } from '../src/financeiro/suspensao.service';
import { AgendadorService } from '../src/jobs/agendador.service';
import {
  FILA_FINANCEIRO,
  FILA_LEMBRETES,
  FILA_PRESENCA,
  JOB_LEMBRAR_AULAS,
  JOB_LEMBRAR_MENSALIDADES,
  JOB_MARCAR_FALTAS,
  JOB_SAIDA_AUTOMATICA,
  JOB_SUSPENDER_INADIMPLENTES,
} from '../src/jobs/filas';
import { FinanceiroProcessor } from '../src/jobs/financeiro.processor';
import { LembretesProcessor } from '../src/jobs/lembretes.processor';
import { PresencaProcessor } from '../src/jobs/presenca.processor';
import type { LembretesService } from '../src/lembretes/lembretes.service';
import type { PresencaService } from '../src/presenca/presenca.service';

/**
 * 🤖 OS ROBÔS (BullMQ + Redis).
 * Nos outros testes eles ficam desligados e o que cada robô FAZ é testado chamando o serviço
 * direto. Aqui o foco é a LIGAÇÃO: os horários registrados num Redis de verdade e cada
 * "operário" chamando o serviço certo.
 */
const DEZ_MINUTOS = 10 * 60_000;
const QUINZE_MINUTOS = 15 * 60_000;

describe('Robôs agendados (Redis de verdade)', () => {
  let redis: StartedTestContainer;
  let filas: Record<string, Queue>;

  beforeAll(async () => {
    // Um Redis temporário, só para este teste (some no final)
    redis = await new GenericContainer('redis:8-alpine').withExposedPorts(6379).start();
    const connection = { host: redis.getHost(), port: redis.getMappedPort(6379) };
    filas = Object.fromEntries(
      [FILA_FINANCEIRO, FILA_PRESENCA, FILA_LEMBRETES].map((nome) => [
        nome,
        new Queue(nome, { connection }),
      ]),
    );
  });

  afterAll(async () => {
    await Promise.all(Object.values(filas ?? {}).map((f) => f.close()));
    await redis?.stop();
  });

  const agendar = () =>
    new AgendadorService(
      filas[FILA_FINANCEIRO]!,
      filas[FILA_PRESENCA]!,
      filas[FILA_LEMBRETES]!,
    ).onApplicationBootstrap();

  /** Os horários registrados numa fila, de um jeito fácil de comparar */
  async function horarios(fila: string) {
    const agendados = await filas[fila]!.getJobSchedulers();
    return agendados
      .map((a) => ({
        id: a.key,
        trabalho: a.name,
        aCada: a.every ?? null,
        horario: a.pattern ?? null,
        fuso: a.tz ?? null,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  it('ao ligar a API, os 5 robôs ficam agendados nos horários certos (fuso de Brasília)', async () => {
    await agendar();

    expect(await horarios(FILA_FINANCEIRO)).toEqual([
      {
        id: 'suspensao-diaria',
        trabalho: JOB_SUSPENDER_INADIMPLENTES,
        aCada: null,
        horario: '0 3 * * *',
        fuso: 'America/Sao_Paulo',
      },
    ]);
    expect(await horarios(FILA_PRESENCA)).toEqual([
      {
        id: 'marcar-faltas',
        trabalho: JOB_MARCAR_FALTAS,
        aCada: QUINZE_MINUTOS,
        horario: null,
        fuso: null,
      },
      {
        id: 'saida-automatica',
        trabalho: JOB_SAIDA_AUTOMATICA,
        aCada: DEZ_MINUTOS,
        horario: null,
        fuso: null,
      },
    ]);
    expect(await horarios(FILA_LEMBRETES)).toEqual([
      {
        id: 'lembrar-aulas',
        trabalho: JOB_LEMBRAR_AULAS,
        aCada: DEZ_MINUTOS,
        horario: null,
        fuso: null,
      },
      {
        id: 'lembrar-mensalidades',
        trabalho: JOB_LEMBRAR_MENSALIDADES,
        aCada: null,
        horario: '0 9 * * *',
        fuso: 'America/Sao_Paulo',
      },
    ]);
  });

  it('religar a API (ou várias cópias ligando juntas) não duplica os horários', async () => {
    await Promise.all([agendar(), agendar(), agendar()]);

    expect(await filas[FILA_FINANCEIRO]!.getJobSchedulersCount()).toBe(1);
    expect(await filas[FILA_PRESENCA]!.getJobSchedulersCount()).toBe(2);
    expect(await filas[FILA_LEMBRETES]!.getJobSchedulersCount()).toBe(2);
  });
});

describe('Operários: cada trabalho chama o serviço certo', () => {
  /** Um "trabalho" do BullMQ com o nome pedido (é só isso que os operários olham) */
  const trabalho = (name: string) => ({ name }) as Parameters<FinanceiroProcessor['process']>[0];

  it('financeiro: suspender inadimplentes', async () => {
    const suspensao = { suspenderInadimplentes: vi.fn().mockResolvedValue({ suspensas: 2 }) };
    const operario = new FinanceiroProcessor(suspensao as unknown as SuspensaoService);

    expect(await operario.process(trabalho(JOB_SUSPENDER_INADIMPLENTES))).toEqual({ suspensas: 2 });
    expect(suspensao.suspenderInadimplentes).toHaveBeenCalledTimes(1);
  });

  it('presença: saída automática e marcar faltas', async () => {
    const presenca = { saidaAutomatica: vi.fn(), marcarFaltas: vi.fn() };
    const operario = new PresencaProcessor(presenca as unknown as PresencaService);

    await operario.process(trabalho(JOB_SAIDA_AUTOMATICA));
    await operario.process(trabalho(JOB_MARCAR_FALTAS));

    expect(presenca.saidaAutomatica).toHaveBeenCalledTimes(1);
    expect(presenca.marcarFaltas).toHaveBeenCalledTimes(1);
  });

  it('lembretes: aulas e mensalidades', async () => {
    const lembretes = { lembrarAulas: vi.fn(), lembrarMensalidades: vi.fn() };
    const operario = new LembretesProcessor(lembretes as unknown as LembretesService);

    await operario.process(trabalho(JOB_LEMBRAR_AULAS));
    await operario.process(trabalho(JOB_LEMBRAR_MENSALIDADES));

    expect(lembretes.lembrarAulas).toHaveBeenCalledTimes(1);
    expect(lembretes.lembrarMensalidades).toHaveBeenCalledTimes(1);
  });

  it('trabalho com nome desconhecido: só avisa no log, não quebra nem chama nada', async () => {
    const lembretes = { lembrarAulas: vi.fn(), lembrarMensalidades: vi.fn() };
    const operario = new LembretesProcessor(lembretes as unknown as LembretesService);

    await expect(operario.process(trabalho('nao-existe'))).resolves.toBeUndefined();
    expect(lembretes.lembrarAulas).not.toHaveBeenCalled();
  });
});
