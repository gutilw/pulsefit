/**
 * Ferramentas de dinheiro. TUDO em centavos inteiros (R$ 149,90 = 14990), nunca em "quebrados".
 *
 * Regra de arredondamento do PulseFit (exigida pelo desafio e documentada no README):
 * a cada etapa, arredonda para o centavo mais próximo; quando cair exatamente na metade,
 * arredonda PARA CIMA ("meio para cima"). Ex.: 499,5 centavos → 500 centavos.
 */

/** Divide n por d arredondando meio para cima (para números positivos). */
function dividirArredondando(n: number, d: number): number {
  return Math.floor((2 * n + d) / (2 * d));
}

/**
 * Quanto é `percentual`% de um valor em centavos, já arredondado.
 * Aceita percentuais com até 3 casas decimais (ex.: 0.033 para os juros diários).
 *
 *   porcento(14990, 15)    → 2249   (15% de R$ 149,90 = R$ 22,485 → R$ 22,49)
 *   porcento(9990, 5)      → 500    (5% de R$ 99,90 = R$ 4,995 → R$ 5,00)
 *   porcento(14990, 0.165) → 25     (0,165% de R$ 149,90 = R$ 0,247 → R$ 0,25)
 */
export function porcento(valorCentavos: number, percentual: number): number {
  if (!Number.isInteger(valorCentavos) || valorCentavos < 0) {
    throw new RangeError('valorCentavos deve ser um inteiro >= 0');
  }
  if (percentual < 0) throw new RangeError('percentual deve ser >= 0');
  // Converte o percentual para milésimos inteiros (0,033% → 33) e faz a conta só com inteiros
  const milesimos = Math.round(percentual * 1000);
  return dividirArredondando(valorCentavos * milesimos, 100 * 1000);
}

/** Mostra centavos como dinheiro: 12104 → "R$ 121,04" */
export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * O que a pessoa digitou → centavos, SEM passar por número quebrado (float):
 *   "149,90" → 14990 · "1.299,9" → 129990 · "99" → 9900 · "R$ 0,5" → 50
 * Devolve null se não for um valor válido (letras, mais de 2 casas, vazio...).
 */
export function reaisParaCentavos(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, '');
  // Reais sem ponto ("1299") ou com ponto de milhar no lugar certo ("1.299", "12.345.678")
  const partes = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(limpo);
  if (!partes) return null;
  const [, reais = '', centavos = ''] = partes;
  return Number(reais.replace(/\./g, '')) * 100 + Number(centavos.padEnd(2, '0'));
}
