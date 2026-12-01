export const DIAS_DE_ANTECEDENCIA = 7;
const UM_DIA_MS = 24 * 60 * 60 * 1000;

export interface SituacaoDaReserva {
  agora: Date;
  inicioDaAula: Date;
  aulaCancelada: boolean;
  assinaturaAtiva: boolean;
  bloqueadoAte: Date | null; // null = não está bloqueado
  limiteAulasSemana: number | null; // null = plano ilimitado
  reservasNaSemana: number; // quantas reservas o aluno já tem na semana da aula
}

/** Devolve o MOTIVO para não poder reservar, ou null se pode reservar */
export function motivoParaNaoReservar(s: SituacaoDaReserva): string | null {
  // 1. Aula cancelada
  if (s.aulaCancelada) return 'Esta aula foi cancelada';

  // 2. A aula já começou (ou começa agora)
  if (s.inicioDaAula <= s.agora) return 'Esta aula já começou';

  // 3. Falta mais de 7 dias
  const faltaMs = s.inicioDaAula.getTime() - s.agora.getTime();
  if (faltaMs > DIAS_DE_ANTECEDENCIA * UM_DIA_MS) {
    return `Só é possível reservar com até ${DIAS_DE_ANTECEDENCIA} dias de antecedência`;
  }

  // 4. Sem assinatura ativa
  if (!s.assinaturaAtiva) return 'Você precisa de uma assinatura ativa para reservar';

  // 5. Bloqueado por faltas (e o bloqueio ainda não acabou)
  if (s.bloqueadoAte !== null && s.bloqueadoAte > s.agora) {
    return 'Você está bloqueado para novas reservas por causa de faltas';
  }

  // 6. Limite semanal do plano (null = ilimitado, não tem limite)
  if (s.limiteAulasSemana !== null && s.reservasNaSemana >= s.limiteAulasSemana) {
    return `Você já atingiu o limite de ${s.limiteAulasSemana} aulas por semana do seu plano`;
  }

  // Passou por tudo!
  return null;
}
