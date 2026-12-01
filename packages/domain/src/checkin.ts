export const MINUTOS_ANTES_DA_AULA = 15;

export interface SituacaoDoCheckin {
  assinaturaAtiva: boolean;
  acessoTodasUnidades: boolean; // o plano vale em qualquer unidade?
  unidadeDeOrigemId: string; // a unidade em que o aluno se matriculou
  unidadeDoCheckinId: string; // a unidade em que ele está tentando entrar
  lotacaoAtual: number; // quantas pessoas estão lá dentro agora
  capacidadeMaxima: number;
}

/** Devolve o MOTIVO para barrar a entrada, ou null se o aluno pode entrar */
export function motivoParaRecusarCheckin(s: SituacaoDoCheckin): string | null {
  // 1. Assinatura precisa estar ativa (nada de suspensa ou pendente)
  if (!s.assinaturaAtiva) return 'A assinatura do aluno não está ativa';

  // 2. Plano "só da unidade de origem" não entra em outra unidade
  if (!s.acessoTodasUnidades && s.unidadeDeOrigemId !== s.unidadeDoCheckinId) {
    return 'O plano do aluno não dá acesso a esta unidade';
  }

  // 3. Unidade cheia
  if (s.lotacaoAtual >= s.capacidadeMaxima) {
    return `Unidade lotada (${s.lotacaoAtual} de ${s.capacidadeMaxima} pessoas)`;
  }

  return null;
}

/**
 * O check-in confirma presença nas aulas reservadas que:
 * - começam em até 15 minutos depois da entrada, OU
 * - já começaram e ainda não terminaram (chegou um pouco atrasado).
 */
export function aulaContaComoPresenca(aula: { inicio: Date; fim: Date }, entrada: Date): boolean {
  const limite = new Date(entrada.getTime() + MINUTOS_ANTES_DA_AULA * 60_000);
  return aula.inicio <= limite && aula.fim > entrada;
}
