import type { ChavePublicaPush } from '@pulsefit/contracts';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/cliente';

/**
 * Em que pé estão as notificações NESTE aparelho:
 * - carregando: ainda conferindo
 * - sem-suporte: navegador sem push (ou app fora da versão final, sem Service Worker)
 * - bloqueado: a pessoa disse "não" (só dá para mudar nas configurações do navegador)
 * - desligado: pode pedir
 * - ligado: inscrito e recebendo
 */
export type EstadoPush = 'carregando' | 'sem-suporte' | 'bloqueado' | 'desligado' | 'ligado';

/** A chave pública vem em "base64url"; o navegador quer os bytes */
export function chaveParaBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const texto = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(texto.length));
  for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i);
  return bytes;
}

const temSuporte = () =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'PushManager' in window &&
  'serviceWorker' in navigator;

/**
 * O Service Worker do app (só existe na versão final; em `pnpm dev` não há).
 * Na 1ª visita ele ainda está se instalando quando a tela pergunta: em vez de desistir na hora
 * (e esconder o convite), espera até 3 s por ele.
 */
async function registroDoApp(): Promise<ServiceWorkerRegistration | undefined> {
  const jaInstalado = await navigator.serviceWorker.getRegistration();
  if (jaInstalado) return jaInstalado;
  const pronto = navigator.serviceWorker.ready as Promise<ServiceWorkerRegistration> | undefined;
  if (!pronto) return undefined;
  const desiste = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 3000));
  return Promise.race([pronto, desiste]);
}

/**
 * 🔔 Liga e desliga as notificações deste aparelho.
 * IMPORTANTE: só chame `ativar` num clique da pessoa, num momento em que faça sentido
 * ("quer ser avisado quando sair sua vaga?") — nunca ao abrir o app.
 */
export function usePush() {
  const [estado, setEstado] = useState<EstadoPush>('carregando');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const conferir = useCallback(async () => {
    if (!temSuporte()) return setEstado('sem-suporte');
    if (Notification.permission === 'denied') return setEstado('bloqueado');
    const registro = await registroDoApp();
    if (!registro) return setEstado('sem-suporte');
    const inscricao = await registro.pushManager.getSubscription();
    setEstado(inscricao && Notification.permission === 'granted' ? 'ligado' : 'desligado');
  }, []);

  useEffect(() => {
    void conferir();
  }, [conferir]);

  async function ativar() {
    setOcupado(true);
    setErro(null);
    try {
      // 1. Pede a permissão (a janelinha do navegador)
      const permissao = await Notification.requestPermission();
      if (permissao !== 'granted') {
        setEstado(permissao === 'denied' ? 'bloqueado' : 'desligado');
        return;
      }
      // 2. Pede ao navegador um "endereço de entrega", assinado com a chave pública da API
      const registro = await registroDoApp();
      if (!registro) throw new Error('sem Service Worker');
      const { chavePublica } = await api<ChavePublicaPush>('/push/chave-publica');
      const inscricao = await registro.pushManager.subscribe({
        userVisibleOnly: true, // toda mensagem vira notificação visível (regra dos navegadores)
        applicationServerKey: chaveParaBytes(chavePublica),
      });
      // 3. Entrega o endereço para a API guardar
      await api('/push/inscricoes', { metodo: 'POST', corpo: inscricao.toJSON() });
      setEstado('ligado');
    } catch {
      setErro('Não foi possível ligar as notificações. Tente de novo mais tarde.');
    } finally {
      setOcupado(false);
    }
  }

  async function desativar() {
    setOcupado(true);
    setErro(null);
    try {
      const inscricao = await (await registroDoApp())?.pushManager.getSubscription();
      if (inscricao) {
        await api('/push/inscricoes', {
          metodo: 'DELETE',
          corpo: { endpoint: inscricao.endpoint },
        });
        await inscricao.unsubscribe();
      }
      setEstado('desligado');
    } catch {
      setErro('Não foi possível desligar as notificações. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  return { estado, ocupado, erro, ativar, desativar };
}
