import { describe, expect, it } from 'vitest';
import { agoraEmBrasilia, estaAberta, formatarCep, resumirSemana } from './funcionamento.ts';

const semanaPadrao = [
  ...[1, 2, 3, 4, 5].map((dia) => ({ diaDaSemana: dia, abre: '06:00', fecha: '23:00' })),
  { diaDaSemana: 6, abre: '08:00', fecha: '18:00' },
];

/** Um instante dado no horário de Brasília */
const em = (iso: string) => new Date(`${iso}-03:00`);

describe('agoraEmBrasilia', () => {
  it('dia da semana ISO e hora de Brasília, mesmo que em UTC já seja outro dia', () => {
    // quinta 03/12/2026 22:30 em Brasília = sexta 01:30 em UTC
    expect(agoraEmBrasilia(em('2026-12-03T22:30:00'))).toEqual({ diaDaSemana: 4, hora: '22:30' });
    // domingo
    expect(agoraEmBrasilia(em('2026-12-06T08:05:00'))).toEqual({ diaDaSemana: 7, hora: '08:05' });
    // meia-noite vira "00", e não "24"
    expect(agoraEmBrasilia(em('2026-12-07T00:10:00'))).toEqual({ diaDaSemana: 1, hora: '00:10' });
  });
});

describe('estaAberta', () => {
  it.each([
    ['quinta 05:59', '2026-12-03T05:59:00', false],
    ['quinta 06:00 (abriu)', '2026-12-03T06:00:00', true],
    ['quinta 22:59', '2026-12-03T22:59:00', true],
    ['quinta 23:00 (fechou)', '2026-12-03T23:00:00', false],
    ['sábado 12:00', '2026-12-05T12:00:00', true],
    ['sábado 18:30', '2026-12-05T18:30:00', false],
    ['domingo (sem horário = fechada)', '2026-12-06T10:00:00', false],
  ])('%s → %s', (_, quando, esperado) => {
    expect(estaAberta(semanaPadrao, em(quando))).toBe(esperado);
  });

  it('sem nenhum horário cadastrado: fechada', () => {
    expect(estaAberta([], em('2026-12-03T12:00:00'))).toBe(false);
  });
});

describe('resumirSemana', () => {
  it('junta os dias seguidos com o mesmo horário', () => {
    expect(resumirSemana(semanaPadrao)).toEqual([
      'Segunda a Sexta: 06:00 às 23:00',
      'Sábado: 08:00 às 18:00',
      'Domingo: fechada',
    ]);
  });

  it('dias soltos e a ordem não importa', () => {
    expect(
      resumirSemana([
        { diaDaSemana: 7, abre: '08:00', fecha: '14:00' },
        { diaDaSemana: 1, abre: '06:00', fecha: '22:00' },
        { diaDaSemana: 3, abre: '06:00', fecha: '22:00' },
      ]),
    ).toEqual([
      'Segunda: 06:00 às 22:00',
      'Terça: fechada',
      'Quarta: 06:00 às 22:00',
      'Quinta a Sábado: fechada',
      'Domingo: 08:00 às 14:00',
    ]);
  });

  it('sem horários: fechada a semana toda', () => {
    expect(resumirSemana([])).toEqual(['Segunda a Domingo: fechada']);
  });
});

describe('formatarCep', () => {
  it('coloca o traço', () => {
    expect(formatarCep('01310200')).toBe('01310-200');
  });
});
