import { diasEntre, somarDias } from './datas.ts';

/** Quantos dias de atraso a academia tolera antes de suspender */
export const DIAS_ATE_SUSPENDER = 10;

/** Essa mensalidade (vencida em `vencimento`) já deve suspender a assinatura? */
export function deveSuspender(vencimento: string, hoje: string): boolean {
  return diasEntre(vencimento, hoje) > DIAS_ATE_SUSPENDER;
}

/** Quem venceu ANTES desta data está há mais de 10 dias atrasado */
export function dataLimiteParaSuspensao(hoje: string): string {
  return somarDias(hoje, -DIAS_ATE_SUSPENDER);
}
