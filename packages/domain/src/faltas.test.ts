import { describe, expect, it } from 'vitest';
import { bloqueioPorFaltas, statusAoCancelar } from './faltas.ts';

const agora = new Date('2026-12-01T10:00:00-03:00');
const horasDepois = (h: number) => new Date(agora.getTime() + h * 60 * 60 * 1000);

describe('statusAoCancelar(inicioDaAula, agora)', () => {
  it.each([
    [24, 'CANCELADA'], // um dia antes: tranquilo
    [2, 'CANCELADA'], // exatamente 2h antes: ainda sem penalidade
    [1.99, 'FALTA'], // 1h59 antes: em cima da hora
    [0.5, 'FALTA'], // meia hora antes
  ] as const)('cancelando %f h antes da aula → %s', (horas, esperado) => {
    expect(statusAoCancelar(horasDepois(horas), agora)).toBe(esperado);
  });
});

describe('bloqueioPorFaltas(faltasNosUltimos30Dias, agora)', () => {
  it('menos de 3 faltas: não bloqueia (null)', () => {
    expect(bloqueioPorFaltas(0, agora)).toBeNull();
    expect(bloqueioPorFaltas(2, agora)).toBeNull();
  });

  it('3 faltas: bloqueia por 7 dias a partir de agora', () => {
    expect(bloqueioPorFaltas(3, agora)).toEqual(new Date('2026-12-08T10:00:00-03:00'));
  });

  it('mais de 3 faltas: também bloqueia 7 dias', () => {
    expect(bloqueioPorFaltas(5, agora)).toEqual(new Date('2026-12-08T10:00:00-03:00'));
  });
});
