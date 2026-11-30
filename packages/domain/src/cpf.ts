/** Tira pontos, traços e espaços: "123.456.789-09" → "12345678909" */
export function somenteDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}

/**
 * Confere se um CPF é válido pelos 2 dígitos verificadores (os 2 últimos números).
 *
 * Como funciona:
 * - 1º dígito: multiplica os 9 primeiros por 10, 9, 8... 2, soma tudo,
 *   pega o resto da divisão por 11. Se o resto for menor que 2, o dígito é 0; senão, é 11 - resto.
 * - 2º dígito: mesma coisa com os 10 primeiros, multiplicando por 11, 10... 2.
 * - CPFs com todos os números iguais (111.111.111-11) passam na conta, mas são inválidos.
 */
export function cpfValido(cpf: string): boolean {
  const d = somenteDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;

  const digitoVerificador = (quantos: number) => {
    let soma = 0;
    for (let i = 0; i < quantos; i++) soma += Number(d[i]) * (quantos + 1 - i);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };

  return digitoVerificador(9) === Number(d[9]) && digitoVerificador(10) === Number(d[10]);
}
