import { conteudoDoQr, gerarCodigoQr, gerarSegredoQr } from '@pulsefit/domain';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const alunoId = '0d5f8e5a-3b1c-4e8f-9a2b-1c3d5e7f9a0b';
const segredo = gerarSegredoQr();
const segredoNaApi = { 'GET /api/qr/meu-segredo': Response.json({ alunoId, segredo }) };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('tela Meu QR (/meu-qr)', () => {
  it('o aluno vê a aba "Meu QR"', async () => {
    fingirApi({ ...sessaoDeAluno, ...segredoNaApi, 'GET /api/aulas': Response.json([]) });
    await renderizarApp('/aulas');
    expect(await screen.findByRole('link', { name: /Meu QR/ })).toBeInTheDocument();
  });

  it('🔳 mostra o QR com o código de AGORA ("idDoAluno.codigo")', async () => {
    fingirApi({ ...sessaoDeAluno, ...segredoNaApi });
    await renderizarApp('/meu-qr');

    const qr = await screen.findByRole('img', { name: 'QR Code de check-in' });
    const esperado = conteudoDoQr(alunoId, await gerarCodigoQr(segredo));
    expect(qr).toHaveAttribute('data-conteudo', esperado);
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it('mostra quantos segundos faltam para o código trocar', async () => {
    fingirApi({ ...sessaoDeAluno, ...segredoNaApi });
    await renderizarApp('/meu-qr');

    expect(await screen.findByText(/Muda em \d+ s/)).toBeInTheDocument();
  });

  it('⏱️ depois de 30 segundos, o código troca sozinho', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-01T19:00:05-03:00'));
    fingirApi({ ...sessaoDeAluno, ...segredoNaApi });
    await renderizarApp('/meu-qr');

    const qr = await screen.findByRole('img', { name: 'QR Code de check-in' });
    const antes = qr.getAttribute('data-conteudo');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    await waitFor(() => expect(qr.getAttribute('data-conteudo')).not.toBe(antes));
    const esperado = conteudoDoQr(
      alunoId,
      await gerarCodigoQr(segredo, new Date('2026-12-01T19:00:35-03:00')),
    );
    expect(qr.getAttribute('data-conteudo')).toBe(esperado);
  });

  it('se não carregar: mostra o erro', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/qr/meu-segredo': Response.json({ message: 'x' }, { status: 500 }),
    });
    await renderizarApp('/meu-qr');

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível gerar seu QR.');
  });
});
