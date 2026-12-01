export const HORAS_MINIMAS_PARA_CANCELAR = 2;
export const FALTAS_PARA_BLOQUEAR = 3;
export const DIAS_DA_JANELA_DE_FALTAS = 30;
export const DIAS_DE_BLOQUEIO = 7;

const UMA_HORA_MS = 60 * 60 * 1000;

/**
 * Cancelou com 2h ou mais de antecedência → CANCELADA (sem penalidade).
 * Menos de 2h → FALTA.
 */
export function statusAoCancelar(inicioDaAula: Date, agora: Date): 'CANCELADA' | 'FALTA' {
  const faltaMs = inicioDaAula.getTime() - agora.getTime();
  return faltaMs >= HORAS_MINIMAS_PARA_CANCELAR * UMA_HORA_MS ? 'CANCELADA' : 'FALTA';
}

/**
 * Com 3 faltas ou mais nos últimos 30 dias, devolve até quando o aluno fica
 * bloqueado (agora + 7 dias). Com menos, devolve null (sem bloqueio).
 */
export function bloqueioPorFaltas(faltasNosUltimos30Dias: number, agora: Date): Date | null {
  if (faltasNosUltimos30Dias < FALTAS_PARA_BLOQUEAR) return null;
  return new Date(agora.getTime() + DIAS_DE_BLOQUEIO * 24 * UMA_HORA_MS);
}
