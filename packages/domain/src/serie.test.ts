import { describe, expect, it } from 'vitest';
import { gerarHorariosDaSerie } from './serie.ts';

// Calendário de referência: 01/12/2026 é uma TERÇA-FEIRA.
// 0 = domingo, 1 = segunda, 2 = terça, 3 = quarta, 4 = quinta, 5 = sexta, 6 = sábado

describe('gerarHorariosDaSerie', () => {
  it('"toda terça e quinta às 19h" durante 1 semana', () => {
    expect(
      gerarHorariosDaSerie({
        diasDaSemana: [2, 4],
        hora: '19:00',
        de: '2026-12-01',
        ate: '2026-12-07',
      }),
    ).toEqual(['2026-12-01T19:00:00-03:00', '2026-12-03T19:00:00-03:00']);
  });

  it('o último dia (ate) também conta', () => {
    expect(
      gerarHorariosDaSerie({
        diasDaSemana: [2],
        hora: '07:30',
        de: '2026-12-01',
        ate: '2026-12-08',
      }),
    ).toEqual(['2026-12-01T07:30:00-03:00', '2026-12-08T07:30:00-03:00']);
  });

  it('atravessa a virada do ano, sempre em ordem', () => {
    expect(
      gerarHorariosDaSerie({
        diasDaSemana: [4, 2],
        hora: '19:00',
        de: '2026-12-29',
        ate: '2027-01-05',
      }),
    ).toEqual([
      '2026-12-29T19:00:00-03:00', // terça
      '2026-12-31T19:00:00-03:00', // quinta
      '2027-01-05T19:00:00-03:00', // terça
    ]);
  });

  it('3 meses de terças e quintas = 26 aulas', () => {
    const horarios = gerarHorariosDaSerie({
      diasDaSemana: [2, 4],
      hora: '19:00',
      de: '2026-12-01',
      ate: '2027-02-28',
    });
    expect(horarios).toHaveLength(26);
  });

  it('nenhum dia do período cai na semana pedida: lista vazia', () => {
    // de terça a quinta, pedindo só domingo
    expect(
      gerarHorariosDaSerie({
        diasDaSemana: [0],
        hora: '09:00',
        de: '2026-12-01',
        ate: '2026-12-03',
      }),
    ).toEqual([]);
  });

  it('período de um dia só', () => {
    expect(
      gerarHorariosDaSerie({
        diasDaSemana: [2],
        hora: '19:00',
        de: '2026-12-01',
        ate: '2026-12-01',
      }),
    ).toEqual(['2026-12-01T19:00:00-03:00']);
  });
});
