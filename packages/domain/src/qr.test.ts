import { describe, expect, it } from 'vitest';
import {
  conferirCodigoQr,
  conteudoDoQr,
  gerarCodigoQr,
  gerarSegredoQr,
  lerConteudoDoQr,
  segredoDeTexto,
  segundosParaTrocarCodigo,
} from './qr.ts';

// Vetores oficiais da RFC 6238 (SHA-1), segredo "12345678901234567890".
// A RFC mostra 8 dígitos; com 6 dígitos ficam os 6 últimos.
const SEGREDO_RFC = segredoDeTexto('12345678901234567890');

describe('gerarCodigoQr — confere com a RFC 6238', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('instante %i s → %s', async (segundos, esperado) => {
    expect(await gerarCodigoQr(SEGREDO_RFC, new Date(segundos * 1000))).toBe(esperado);
  });
});

describe('conferirCodigoQr', () => {
  const agora = new Date('2026-12-01T19:00:10-03:00');

  it('aceita o código da janela atual', async () => {
    const segredo = gerarSegredoQr();
    const codigo = await gerarCodigoQr(segredo, agora);
    expect(await conferirCodigoQr(segredo, codigo, agora)).toBe(true);
  });

  it('aceita o código da janela anterior (diferença de relógio de alguns segundos)', async () => {
    const segredo = gerarSegredoQr();
    const codigo = await gerarCodigoQr(segredo, new Date(agora.getTime() - 30_000));
    expect(await conferirCodigoQr(segredo, codigo, agora)).toBe(true);
  });

  it('📸 recusa um print de 1 minuto atrás', async () => {
    const segredo = gerarSegredoQr();
    const codigoVelho = await gerarCodigoQr(segredo, new Date(agora.getTime() - 60_000));
    expect(await conferirCodigoQr(segredo, codigoVelho, agora)).toBe(false);
  });

  it('recusa o código de OUTRO aluno (outro segredo)', async () => {
    const codigo = await gerarCodigoQr(gerarSegredoQr(), agora);
    expect(await conferirCodigoQr(gerarSegredoQr(), codigo, agora)).toBe(false);
  });

  it('recusa lixo', async () => {
    expect(await conferirCodigoQr(gerarSegredoQr(), 'abc', agora)).toBe(false);
  });
});

describe('gerarSegredoQr', () => {
  it('cada aluno ganha um segredo diferente', () => {
    expect(gerarSegredoQr()).not.toBe(gerarSegredoQr());
    expect(gerarSegredoQr()).toMatch(/^[A-Za-z0-9_-]{27}$/);
  });
});

describe('conteúdo do QR', () => {
  const alunoId = '0d5f8e5a-3b1c-4e8f-9a2b-1c3d5e7f9a0b';

  it('vai e volta: "idDoAluno.codigo"', () => {
    const texto = conteudoDoQr(alunoId, '482913');
    expect(texto).toBe(`${alunoId}.482913`);
    expect(lerConteudoDoQr(texto)).toEqual({ alunoId, codigo: '482913' });
  });

  it.each(['qualquer coisa', `${alunoId}.12`, `${alunoId}`, 'abc.123456'])(
    'texto fora do formato → null (%s)',
    (texto) => {
      expect(lerConteudoDoQr(texto)).toBeNull();
    },
  );
});

describe('segundosParaTrocarCodigo', () => {
  it.each([
    ['2026-12-01T19:00:00Z', 30],
    ['2026-12-01T19:00:01Z', 29],
    ['2026-12-01T19:00:29Z', 1],
    ['2026-12-01T19:00:30Z', 30],
  ])('%s → %i s', (iso, segundos) => {
    expect(segundosParaTrocarCodigo(new Date(iso))).toBe(segundos);
  });
});
