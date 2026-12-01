import { describe, expect, it } from 'vitest';
import { motivoParaNaoReservar, type SituacaoDaReserva } from './reserva.ts';

const agora = new Date('2026-12-01T10:00:00-03:00');
const horas = (h: number) => new Date(agora.getTime() + h * 60 * 60 * 1000);
const dias = (d: number) => horas(d * 24);

/** Uma situação em que DÁ para reservar; cada teste muda só uma coisa */
const tudoCerto: SituacaoDaReserva = {
  agora,
  inicioDaAula: dias(2),
  aulaCancelada: false,
  assinaturaAtiva: true,
  bloqueadoAte: null,
  limiteAulasSemana: 3,
  reservasNaSemana: 1,
};

describe('motivoParaNaoReservar', () => {
  it('tudo certo → null (pode reservar)', () => {
    expect(motivoParaNaoReservar(tudoCerto)).toBeNull();
  });

  describe('antecedência', () => {
    it('aula daqui a exatamente 7 dias: pode', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, inicioDaAula: dias(7) })).toBeNull();
    });

    it('aula daqui a 7 dias e 1 hora: ainda não abriu', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, inicioDaAula: horas(7 * 24 + 1) })).toBe(
        'Só é possível reservar com até 7 dias de antecedência',
      );
    });

    it('aula que já começou: não pode', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, inicioDaAula: horas(-0.5) })).toBe(
        'Esta aula já começou',
      );
    });

    it('aula começando agora: não pode', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, inicioDaAula: agora })).toBe(
        'Esta aula já começou',
      );
    });
  });

  it('aula cancelada', () => {
    expect(motivoParaNaoReservar({ ...tudoCerto, aulaCancelada: true })).toBe(
      'Esta aula foi cancelada',
    );
  });

  it('sem assinatura ativa', () => {
    expect(motivoParaNaoReservar({ ...tudoCerto, assinaturaAtiva: false })).toBe(
      'Você precisa de uma assinatura ativa para reservar',
    );
  });

  describe('bloqueio por faltas', () => {
    it('bloqueado até amanhã: não pode', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, bloqueadoAte: dias(1) })).toBe(
        'Você está bloqueado para novas reservas por causa de faltas',
      );
    });

    it('o bloqueio já acabou (ontem): pode', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, bloqueadoAte: dias(-1) })).toBeNull();
    });
  });

  describe('limite semanal do plano', () => {
    it('já tem 3 reservas na semana, limite 3: não pode', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, reservasNaSemana: 3 })).toBe(
        'Você já atingiu o limite de 3 aulas por semana do seu plano',
      );
    });

    it('tem 2 reservas, limite 3: ainda pode', () => {
      expect(motivoParaNaoReservar({ ...tudoCerto, reservasNaSemana: 2 })).toBeNull();
    });

    it('plano ilimitado (limite null): pode, mesmo com muitas reservas', () => {
      expect(
        motivoParaNaoReservar({ ...tudoCerto, limiteAulasSemana: null, reservasNaSemana: 50 }),
      ).toBeNull();
    });

    it('a mensagem mostra o limite do plano', () => {
      expect(
        motivoParaNaoReservar({ ...tudoCerto, limiteAulasSemana: 5, reservasNaSemana: 5 }),
      ).toBe('Você já atingiu o limite de 5 aulas por semana do seu plano');
    });
  });

  it('vários problemas ao mesmo tempo: avisa o primeiro da lista (aula cancelada)', () => {
    expect(
      motivoParaNaoReservar({
        ...tudoCerto,
        aulaCancelada: true,
        assinaturaAtiva: false,
        reservasNaSemana: 99,
      }),
    ).toBe('Esta aula foi cancelada');
  });
});
