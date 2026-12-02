import type { ExecucaoEntrada } from '@pulsefit/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { banco } from '../offline/banco';
import { contarPendentes, enviarFila, guardarTreino, type EnviarLote } from '../offline/fila';

const ANA = '11111111-1111-4111-8111-111111111111';
const BETO = '22222222-2222-4222-8222-222222222222';

let contador = 0;
function umTreino(): ExecucaoEntrada {
  contador++;
  return {
    clientId: `00000000-0000-4000-8000-${String(contador).padStart(12, '0')}`,
    versaoId: '99999999-9999-4999-8999-999999999999',
    feitoEm: new Date().toISOString(),
    series: [
      { itemId: '88888888-8888-4888-8888-888888888888', numero: 1, repeticoes: 10, cargaKg: 40 },
    ],
  };
}

/** Uma API de mentira que responde o status escolhido para cada treino */
function apiQueResponde(status: (e: ExecucaoEntrada) => 'SALVA' | 'JA_EXISTIA' | 'REJEITADA') {
  return vi.fn<EnviarLote>(async (execucoes) => ({
    resultados: execucoes.map((e) => {
      const s = status(e);
      return {
        clientId: e.clientId,
        status: s,
        motivo: s === 'REJEITADA' ? 'Ficha não encontrada' : null,
      };
    }),
  }));
}

beforeEach(async () => {
  await banco.fila.clear();
});

describe('fila de treinos offline', () => {
  it('guardado fica PENDENTE; enviado com sucesso sai da fila', async () => {
    await guardarTreino(ANA, umTreino());
    await guardarTreino(ANA, umTreino());
    expect(await contarPendentes(ANA)).toBe(2);

    const enviar = apiQueResponde(() => 'SALVA');
    const resumo = await enviarFila(ANA, enviar);

    expect(resumo).toEqual({ enviados: 2, rejeitados: 0, pendentes: 0 });
    expect(await banco.fila.count()).toBe(0);
  });

  it('JA_EXISTIA também sai da fila (chegou antes, a resposta é que se perdeu)', async () => {
    await guardarTreino(ANA, umTreino());
    const resumo = await enviarFila(
      ANA,
      apiQueResponde(() => 'JA_EXISTIA'),
    );
    expect(resumo.enviados).toBe(1);
    expect(await banco.fila.count()).toBe(0);
  });

  it('REJEITADA fica guardada com o motivo e não é reenviada', async () => {
    const ruim = umTreino();
    await guardarTreino(ANA, ruim);
    await guardarTreino(ANA, umTreino());

    const resumo = await enviarFila(
      ANA,
      apiQueResponde((e) => (e.clientId === ruim.clientId ? 'REJEITADA' : 'SALVA')),
    );

    expect(resumo).toEqual({ enviados: 1, rejeitados: 1, pendentes: 0 });
    expect(await banco.fila.get(ruim.clientId)).toMatchObject({
      status: 'REJEITADA',
      motivo: 'Ficha não encontrada',
    });

    const deNovo = apiQueResponde(() => 'SALVA');
    await enviarFila(ANA, deNovo);
    expect(deNovo).not.toHaveBeenCalled();
  });

  it('sem internet: nada se perde, tudo continua PENDENTE', async () => {
    await guardarTreino(ANA, umTreino());
    const semInternet = vi.fn<EnviarLote>().mockRejectedValue(new TypeError('Failed to fetch'));

    const resumo = await enviarFila(ANA, semInternet);

    expect(resumo).toEqual({ enviados: 0, rejeitados: 0, pendentes: 1 });
    expect(await contarPendentes(ANA)).toBe(1);
  });

  it('só envia os treinos de quem está logado', async () => {
    const daAna = umTreino();
    await guardarTreino(ANA, daAna);
    await guardarTreino(BETO, umTreino());

    const enviar = apiQueResponde(() => 'SALVA');
    await enviarFila(ANA, enviar);

    expect(enviar).toHaveBeenCalledWith([daAna]);
    expect(await contarPendentes(BETO)).toBe(1);
  });

  it('chamado duas vezes ao mesmo tempo: envia uma vez só', async () => {
    await guardarTreino(ANA, umTreino());
    const enviar = apiQueResponde(() => 'SALVA');

    await Promise.all([enviarFila(ANA, enviar), enviarFila(ANA, enviar)]);

    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it('muitos treinos: manda em lotes de até 50, do mais antigo para o mais novo', async () => {
    const treinos = Array.from({ length: 120 }, umTreino);
    for (const t of treinos) await guardarTreino(ANA, t);
    const enviar = apiQueResponde(() => 'SALVA');

    await enviarFila(ANA, enviar);

    expect(enviar.mock.calls.map(([lote]) => lote.length)).toEqual([50, 50, 20]);
    expect(enviar.mock.calls[0]![0][0]!.clientId).toBe(treinos[0]!.clientId);
  });
});
