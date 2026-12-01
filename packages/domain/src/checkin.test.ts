import { describe, expect, it } from 'vitest';
import {
  aulaContaComoPresenca,
  motivoParaRecusarCheckin,
  type SituacaoDoCheckin,
} from './checkin.ts';

/** Uma situação em que o aluno PODE entrar; cada teste muda só uma coisa */
const tudoCerto: SituacaoDoCheckin = {
  assinaturaAtiva: true,
  acessoTodasUnidades: false,
  unidadeDeOrigemId: 'centro',
  unidadeDoCheckinId: 'centro',
  lotacaoAtual: 50,
  capacidadeMaxima: 120,
};

describe('motivoParaRecusarCheckin', () => {
  it('tudo certo → null (pode entrar)', () => {
    expect(motivoParaRecusarCheckin(tudoCerto)).toBeNull();
  });

  it('assinatura não ativa', () => {
    expect(motivoParaRecusarCheckin({ ...tudoCerto, assinaturaAtiva: false })).toBe(
      'A assinatura do aluno não está ativa',
    );
  });

  describe('acesso à unidade', () => {
    it('plano só da unidade de origem, tentando entrar em outra: recusa', () => {
      expect(motivoParaRecusarCheckin({ ...tudoCerto, unidadeDoCheckinId: 'savassi' })).toBe(
        'O plano do aluno não dá acesso a esta unidade',
      );
    });

    it('plano com acesso a todas as unidades: pode entrar em outra', () => {
      expect(
        motivoParaRecusarCheckin({
          ...tudoCerto,
          acessoTodasUnidades: true,
          unidadeDoCheckinId: 'savassi',
        }),
      ).toBeNull();
    });
  });

  describe('lotação', () => {
    it('com 119 de 120: ainda cabe um', () => {
      expect(motivoParaRecusarCheckin({ ...tudoCerto, lotacaoAtual: 119 })).toBeNull();
    });

    it('com 120 de 120: lotada', () => {
      expect(motivoParaRecusarCheckin({ ...tudoCerto, lotacaoAtual: 120 })).toBe(
        'Unidade lotada (120 de 120 pessoas)',
      );
    });
  });

  it('vários problemas: avisa o primeiro (assinatura)', () => {
    expect(
      motivoParaRecusarCheckin({
        ...tudoCerto,
        assinaturaAtiva: false,
        unidadeDoCheckinId: 'savassi',
        lotacaoAtual: 999,
      }),
    ).toBe('A assinatura do aluno não está ativa');
  });
});

describe('aulaContaComoPresenca(aula, entrada)', () => {
  const entrada = new Date('2026-12-01T18:50:00-03:00');
  const aula = (inicio: string, minutos = 50) => {
    const i = new Date(`2026-12-01T${inicio}:00-03:00`);
    return { inicio: i, fim: new Date(i.getTime() + minutos * 60_000) };
  };

  it.each([
    ['19:00', true], // começa 10 min depois da entrada
    ['19:05', true], // exatamente 15 min depois
    ['19:06', false], // 16 min depois: cedo demais
    ['18:30', true], // já começou e ainda não acabou (chegou atrasado)
    ['17:00', false], // já terminou
    ['21:00', false], // muito depois
  ])('aula às %s → %s', (inicio, esperado) => {
    expect(aulaContaComoPresenca(aula(inicio), entrada)).toBe(esperado);
  });
});
