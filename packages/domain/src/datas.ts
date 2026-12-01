/**
 * Datas do dia a dia ("2026-12-10"), sem hora e sem fuso horário.
 * Usamos texto AAAA-MM-DD para não ter surpresa de fuso
 * (ex.: meia-noite no Brasil não é meia-noite em UTC).
 */
const UM_DIA_MS = 24 * 60 * 60 * 1000;

function partes(data: string): [number, number, number] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    throw new RangeError(`Data inválida: "${data}" (use AAAA-MM-DD)`);
  }
  return data.split('-').map(Number) as [number, number, number];
}

function paraDiaUTC(data: string): number {
  const [a, m, d] = partes(data);
  return Date.UTC(a, m - 1, d);
}

/**
 * Quantos dias vão de `de` até `ate`. Negativo se `ate` vier antes.
 *   diasEntre('2026-12-10', '2026-12-15') → 5
 *   diasEntre('2026-12-10', '2026-12-10') → 0
 *   diasEntre('2026-12-10', '2026-12-08') → -2
 */
export function diasEntre(de: string, ate: string): number {
  return Math.round((paraDiaUTC(ate) - paraDiaUTC(de)) / UM_DIA_MS);
}

/** Soma dias a uma data: somarDias('2026-12-30', 3) → '2027-01-02' */
export function somarDias(data: string, dias: number): string {
  return new Date(paraDiaUTC(data) + dias * UM_DIA_MS).toISOString().slice(0, 10);
}

/**
 * Soma meses a uma data. Se o dia não existir no mês de chegada, usa o ÚLTIMO dia daquele mês.
 *   somarMeses('2026-12-10', 1)  → '2027-01-10'
 *   somarMeses('2026-01-31', 1)  → '2026-02-28'  (fevereiro não tem dia 31)
 *   somarMeses('2028-01-31', 1)  → '2028-02-29'  (ano bissexto)
 */
export function somarMeses(data: string, meses: number): string {
  const [a, m, d] = partes(data);
  const totalMeses = a * 12 + (m - 1) + meses;
  const ano = Math.floor(totalMeses / 12);
  const mes = (totalMeses % 12) + 1;
  const ultimoDiaDoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const dia = Math.min(d, ultimoDiaDoMes);
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/**
 * Dia da semana de uma data: 0 = domingo, 1 = segunda, ..., 6 = sábado
 *   diaDaSemana('2026-12-01') → 2 (terça-feira)
 */
export function diaDaSemana(data: string): number {
  return new Date(paraDiaUTC(data)).getUTCDay();
}

/**
 * A segunda-feira da semana de uma data (a semana vai de segunda a domingo).
 *   inicioDaSemana('2026-12-03') → '2026-11-30' (quinta → segunda anterior)
 *   inicioDaSemana('2026-12-06') → '2026-11-30' (domingo ainda é da mesma semana)
 */
export function inicioDaSemana(data: string): string {
  const diasDesdeSegunda = (diaDaSemana(data) + 6) % 7;
  return somarDias(data, -diasDesdeSegunda);
}

/** Idade completa em anos numa data: idadeEm('2010-06-15', '2026-06-14') → 15 */
export function idadeEm(nascimento: string, data: string): number {
  const [an, mn, dn] = partes(nascimento);
  const [a, m, d] = partes(data);
  return a - an - (m < mn || (m === mn && d < dn) ? 1 : 0);
}

/** Hoje, no formato AAAA-MM-DD (horário de Brasília). */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  return agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
