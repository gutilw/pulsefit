import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessao } from '../api/sessao';
import { chaveParaBytes, usePush } from '../push/usePush';
import { desfazerPushFalso, ENDPOINT_FALSO, fingirPush } from './push-falso';
import { fingirApi } from './renderizarApp';

afterEach(() => {
  desfazerPushFalso();
});

/** Uma API de mentira que guarda as inscrições recebidas */
function apiDePush() {
  const recebidas: unknown[] = [];
  const canceladas: unknown[] = [];
  sessao.definirToken('pulseira');
  fingirApi({
    'GET /api/push/chave-publica': Response.json({
      chavePublica:
        'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
    }),
    'POST /api/push/inscricoes': (init) => {
      recebidas.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    },
    'DELETE /api/push/inscricoes': (init) => {
      canceladas.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    },
  });
  return { recebidas, canceladas };
}

describe('usePush', () => {
  it('navegador sem push (ou sem Service Worker): sem-suporte', async () => {
    fingirPush({ semServiceWorker: true });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.estado).toBe('sem-suporte'));
  });

  it('a pessoa já tinha bloqueado: bloqueado', async () => {
    fingirPush({ permissao: 'denied' });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.estado).toBe('bloqueado'));
  });

  it('já inscrito com permissão: ligado', async () => {
    fingirPush({ permissao: 'granted', inscrito: true });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.estado).toBe('ligado'));
  });

  it('NÃO pede permissão sozinho: só quando `ativar` é chamado', async () => {
    const { notification } = fingirPush();
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.estado).toBe('desligado'));
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });

  it('ativar: pede permissão, se inscreve com a chave da API e entrega o endereço', async () => {
    const api = apiDePush();
    const { notification, pushManager } = fingirPush();
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.estado).toBe('desligado'));

    await act(() => result.current.ativar());

    expect(notification.requestPermission).toHaveBeenCalledTimes(1);
    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    expect(api.recebidas).toEqual([
      { endpoint: ENDPOINT_FALSO, keys: { p256dh: 'chave-p256dh', auth: 'chave-auth' } },
    ]);
    expect(result.current.estado).toBe('ligado');
  });

  it('a pessoa disse "não" na janelinha: bloqueado, e nada é enviado', async () => {
    const api = apiDePush();
    const { pushManager } = fingirPush({ resposta: 'denied' });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.estado).toBe('desligado'));

    await act(() => result.current.ativar());

    expect(result.current.estado).toBe('bloqueado');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(api.recebidas).toHaveLength(0);
  });

  it('desativar: avisa a API e cancela a inscrição no navegador', async () => {
    const api = apiDePush();
    const { inscricao } = fingirPush({ permissao: 'granted', inscrito: true });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.estado).toBe('ligado'));

    await act(() => result.current.desativar());

    expect(api.canceladas).toEqual([{ endpoint: ENDPOINT_FALSO }]);
    expect(inscricao.unsubscribe).toHaveBeenCalled();
    expect(result.current.estado).toBe('desligado');
  });

  it('chaveParaBytes converte a chave base64url em bytes', () => {
    expect([...chaveParaBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239]);
  });
});

describe('usePush na 1ª visita', () => {
  it('espera o Service Worker terminar de instalar (antes, escondia o convite)', async () => {
    const { pushManager } = fingirPush();
    // Ainda sem registro na hora da pergunta; o "ready" chega um pouco depois
    const sw = navigator.serviceWorker as unknown as Record<string, unknown>;
    sw.getRegistration = vi.fn(async () => undefined);
    sw.ready = new Promise((resolve) => setTimeout(() => resolve({ pushManager }), 50));

    const { result } = renderHook(() => usePush());

    await waitFor(() => expect(result.current.estado).toBe('desligado'));
  });
});
