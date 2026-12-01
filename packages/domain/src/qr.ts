/**
 * QR DINÂMICO do check-in, com TOTP (RFC 6238) — o mesmo esquema dos códigos de 6 dígitos
 * de banco e do Google Authenticator.
 *
 * - Cada aluno tem um SEGREDO (sorteado no servidor, guardado no banco e no celular dele).
 * - A cada 30 segundos, segredo + hora atual → HMAC-SHA1 → um código de 6 dígitos.
 * - O celular gera o código SEM internet; a recepção faz a mesma conta e confere.
 * - Um print antigo tem um código velho e é recusado.
 *
 * Usa a Web Crypto (crypto.subtle), que existe tanto no navegador quanto no Node.
 */

export const PASSO_DO_QR_SEGUNDOS = 30;
const DIGITOS = 6;

/** Converte o segredo (texto base64url) em bytes */
function bytesDoSegredo(segredo: string): Uint8Array<ArrayBuffer> {
  const base64 = segredo.replace(/-/g, '+').replace(/_/g, '/');
  const binario = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

/** Sorteia um segredo novo (20 bytes aleatórios, em base64url) */
export function gerarSegredoQr(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** Em qual "janela" de 30s um instante cai (0, 1, 2...) */
export function janelaDoQr(instante: Date): number {
  return Math.floor(instante.getTime() / 1000 / PASSO_DO_QR_SEGUNDOS);
}

/** Quantos segundos faltam para o código atual trocar */
export function segundosParaTrocarCodigo(instante: Date): number {
  const segundos = Math.floor(instante.getTime() / 1000);
  return PASSO_DO_QR_SEGUNDOS - (segundos % PASSO_DO_QR_SEGUNDOS);
}

/** O núcleo do TOTP: segredo + janela → código de 6 dígitos */
async function codigoDaJanela(segredoBytes: Uint8Array<ArrayBuffer>, janela: number) {
  const mensagem = new ArrayBuffer(8);
  new DataView(mensagem).setBigUint64(0, BigInt(janela));

  const chave = await crypto.subtle.importKey(
    'raw',
    segredoBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', chave, mensagem));

  // "Truncamento dinâmico" da RFC 4226: pega 4 bytes a partir de uma posição do próprio hash
  const deslocamento = hmac[hmac.length - 1]! & 0x0f;
  const numero =
    ((hmac[deslocamento]! & 0x7f) << 24) |
    (hmac[deslocamento + 1]! << 16) |
    (hmac[deslocamento + 2]! << 8) |
    hmac[deslocamento + 3]!;

  return String(numero % 10 ** DIGITOS).padStart(DIGITOS, '0');
}

/** O código de 6 dígitos que vale num instante (o celular do aluno usa isto) */
export function gerarCodigoQr(segredo: string, instante: Date = new Date()): Promise<string> {
  return codigoDaJanela(bytesDoSegredo(segredo), janelaDoQr(instante));
}

/**
 * Confere um código (a recepção usa isto). Aceita a janela ATUAL e a ANTERIOR,
 * para tolerar uns segundos de diferença entre o relógio do celular e o do servidor.
 */
export async function conferirCodigoQr(
  segredo: string,
  codigo: string,
  instante: Date = new Date(),
): Promise<boolean> {
  if (!/^\d{6}$/.test(codigo)) return false;
  const bytes = bytesDoSegredo(segredo);
  const janela = janelaDoQr(instante);
  for (const j of [janela, janela - 1]) {
    if ((await codigoDaJanela(bytes, j)) === codigo) return true;
  }
  return false;
}

/** O texto que vai DENTRO do QR: "idDoAluno.codigo" */
export function conteudoDoQr(alunoId: string, codigo: string): string {
  return `${alunoId}.${codigo}`;
}

/** Lê o texto do QR. Devolve null se não estiver no formato certo. */
export function lerConteudoDoQr(texto: string): { alunoId: string; codigo: string } | null {
  const partes = /^([0-9a-f-]{36})\.(\d{6})$/i.exec(texto.trim());
  return partes ? { alunoId: partes[1]!.toLowerCase(), codigo: partes[2]! } : null;
}

/** Só para os testes da RFC: transforma um texto ASCII num segredo base64url */
export function segredoDeTexto(texto: string): string {
  return btoa(texto).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
