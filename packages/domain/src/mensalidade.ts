import { diasEntre } from './datas.ts';
import { porcento } from './dinheiro.ts';

export type FormaPagamento = 'PIX' | 'BOLETO' | 'CARTAO';

export interface EntradaMensalidade {
  valorOriginalCentavos: number;
  duracaoMeses: 1 | 6 | 12;
  formaPagamento: FormaPagamento;
  vencimento: string; // "AAAA-MM-DD"
  dataPagamento: string; // "AAAA-MM-DD"
}

export interface ResultadoMensalidade {
  valorOriginalCentavos: number;
  descontoCentavos: number;
  multaCentavos: number;
  jurosCentavos: number;
  totalCentavos: number;
  diasAtraso: number;
}

// Desconto (%) de acordo com a duração do plano
const DESCONTO_DO_PLANO = { 1: 0, 6: 8, 12: 15 } as const;

export function calcularMensalidade(entrada: EntradaMensalidade): ResultadoMensalidade {
  const original = entrada.valorOriginalCentavos;

  // Quantos dias de atraso? (se pagou antes, a conta dá negativo, então usamos 0)
  const diasAtraso = Math.max(0, diasEntre(entrada.vencimento, entrada.dataPagamento));

  // ── ATRASADO: sem descontos, com multa e juros sobre o ORIGINAL ──
  if (diasAtraso > 0) {
    const multa = porcento(original, 2);
    const juros = porcento(original, 0.033 * diasAtraso);
    return {
      valorOriginalCentavos: original,
      descontoCentavos: 0,
      multaCentavos: multa,
      jurosCentavos: juros,
      totalCentavos: original + multa + juros,
      diasAtraso,
    };
  }

  // ── EM DIA: desconto do plano e, se for PIX, mais 5% ──
  const descontoPlano = porcento(original, DESCONTO_DO_PLANO[entrada.duracaoMeses]);
  const subtotal = original - descontoPlano;
  const descontoPix = entrada.formaPagamento === 'PIX' ? porcento(subtotal, 5) : 0;

  return {
    valorOriginalCentavos: original,
    descontoCentavos: descontoPlano + descontoPix,
    multaCentavos: 0,
    jurosCentavos: 0,
    totalCentavos: subtotal - descontoPix,
    diasAtraso: 0,
  };
}
