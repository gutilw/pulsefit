import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * "Embaralhador" de senhas. Nunca guardamos a senha de verdade, só o hash.
 *
 * Usa scrypt (vem no próprio Node): é LENTO de propósito, para dificultar quem
 * tentar adivinhar senhas por força bruta. Cada senha ganha um "sal" aleatório,
 * então duas pessoas com a mesma senha têm hashes diferentes.
 *
 * Formato guardado: scrypt$N$r$p$sal$hash (tudo que é preciso para conferir depois)
 */
const PARAMS = { N: 16384, r: 8, p: 1 } as const;
const TAMANHO = 64;

function derivar(senha: string, sal: Buffer, opcoes: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(senha.normalize('NFKC'), sal, TAMANHO, opcoes, (erro, chave) =>
      erro ? reject(erro) : resolve(chave),
    );
  });
}

export async function gerarHashSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await derivar(senha, sal, PARAMS);
  return [
    'scrypt',
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    sal.toString('base64'),
    hash.toString('base64'),
  ].join('$');
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const partes = guardado.split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, n, r, p, salB64, hashB64] = partes as [string, string, string, string, string, string];

  const esperado = Buffer.from(hashB64, 'base64');
  const calculado = await derivar(senha, Buffer.from(salB64, 'base64'), {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  // timingSafeEqual: compara sem "vazar" pelo tempo quantos caracteres bateram
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}
