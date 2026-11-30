import { somarDias, somarMeses } from './datas.ts';

export interface EntradaCronograma {
  inicio: string; // "AAAA-MM-DD"
  duracaoMeses: 1 | 6 | 12;
  valorMensalCentavos: number;
  taxaMatriculaCentavos: number | null; // null = não cobra taxa
}

export interface Parcela {
  vencimento: string;
  valorOriginalCentavos: number;
  taxaMatricula: boolean;
}

export function gerarCronograma(entrada: EntradaCronograma): { fim: string; parcelas: Parcela[] } {
  // Começa com a lista (a "sacola") vazia
  const parcelas: Parcela[] = [];

  // 1. Se tiver taxa de matrícula, ela entra PRIMEIRO, vencendo no dia do início
  if (entrada.taxaMatriculaCentavos !== null) {
    parcelas.push({
      vencimento: entrada.inicio,
      valorOriginalCentavos: entrada.taxaMatriculaCentavos,
      taxaMatricula: true,
    });
  }

  // 2. Uma mensalidade para cada mês do plano
  for (let i = 0; i < entrada.duracaoMeses; i++) {
    parcelas.push({
      vencimento: somarMeses(entrada.inicio, i),
      valorOriginalCentavos: entrada.valorMensalCentavos,
      taxaMatricula: false,
    });
  }

  // 3. O plano termina 1 dia antes de completar a duração
  //    (ex.: começa 10/12/2026, plano de 12 meses → termina 09/12/2027)
  const fim = somarDias(somarMeses(entrada.inicio, entrada.duracaoMeses), -1);

  return { fim, parcelas };
}
