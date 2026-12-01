/**
 * Ferramentas para MOSTRAR datas, horas e textos na tela.
 * Tudo no horário de Brasília, não importa o fuso do celular.
 */
const FUSO = 'America/Sao_Paulo';

/** "2026-12-03T22:00:00.000Z" → "19:00" */
export function formatarHora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** O dia (AAAA-MM-DD) de um horário, no calendário de Brasília */
export function diaEmBrasilia(iso: string | Date): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: FUSO });
}

/**
 * Nome amigável do dia de um horário:
 * "Hoje", "Amanhã" ou "qua., 03/12"
 */
export function formatarDia(iso: string, agora: Date = new Date()): string {
  const dia = diaEmBrasilia(iso);
  const hoje = diaEmBrasilia(agora);
  const amanha = diaEmBrasilia(new Date(agora.getTime() + 24 * 60 * 60 * 1000));
  if (dia === hoje) return 'Hoje';
  if (dia === amanha) return 'Amanhã';
  return new Date(iso).toLocaleDateString('pt-BR', {
    timeZone: FUSO,
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });
}

/**
 * Separa uma lista em grupos por dia (na ordem em que aparecem).
 * Ex.: aulas de segunda e terça → [{ dia: '2026-12-01', itens: [...] }, { dia: '2026-12-02', ... }]
 */
export function agruparPorDia<T extends { inicio: string }>(
  itens: T[],
): { dia: string; itens: T[] }[] {
  const grupos: { dia: string; itens: T[] }[] = [];
  for (const item of itens) {
    const dia = diaEmBrasilia(item.inicio);
    const ultimo = grupos.at(-1);
    if (ultimo?.dia === dia) ultimo.itens.push(item);
    else grupos.push({ dia, itens: [item] });
  }
  return grupos;
}

/**
 * Datas SEM hora que vêm do banco (vencimento, início do plano...):
 * "2026-12-10T00:00:00.000Z" → "10/12/2026".
 * ⚠️ Não converte fuso! Convertendo para Brasília (3h atrás), viraria 09/12.
 */
export function formatarDataDoBanco(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Só o dia (AAAA-MM-DD) de uma data sem hora do banco: "2026-12-10T00:00:00.000Z" → "2026-12-10" */
export const diaDoBanco = (iso: string) => iso.slice(0, 10);

/** 1 → "1 vaga", 3 → "3 vagas", 0 → "Lotada" */
export function formatarVagas(vagasRestantes: number): string {
  if (vagasRestantes <= 0) return 'Lotada';
  return vagasRestantes === 1 ? '1 vaga' : `${vagasRestantes} vagas`;
}

/** 1 → "1º", 2 → "2º" */
export const ordinal = (n: number) => `${n}º`;

export const NOMES_DOS_NIVEIS = {
  INICIANTE: 'Iniciante',
  INTERMEDIARIO: 'Intermediário',
  AVANCADO: 'Avançado',
} as const;
