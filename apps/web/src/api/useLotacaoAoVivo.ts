import type { Lotacao } from '@pulsefit/contracts';
import { useEffect, useState } from 'react';
import { renovarSessao } from './cliente';
import { sessao } from './sessao';

/** Espera antes de tentar reconectar (a conexão caiu, a API reiniciou...) */
const ESPERA_PARA_RECONECTAR_MS = 3000;

/**
 * 📡 "OUVIDO" DA LOTAÇÃO AO VIVO.
 *
 * Abre a conexão SSE /api/unidades/:id/lotacao/stream e devolve sempre o número mais recente.
 * Se a conexão cair, reconecta sozinho. Se a pulseira vencer (401), renova e reconecta.
 *
 * Por que não usar o EventSource do navegador? Porque ele NÃO deixa mandar o cabeçalho
 * Authorization com a pulseira. Então lemos o "fluxo" com fetch, pedaço por pedaço.
 */
export function useLotacaoAoVivo(unidadeId: string | null) {
  const [lotacao, setLotacao] = useState<Lotacao | null>(null);
  const [conectado, setConectado] = useState(false);

  useEffect(() => {
    if (!unidadeId) return;
    const controle = new AbortController();
    let espera: ReturnType<typeof setTimeout> | undefined;
    setLotacao(null);

    async function conectar() {
      try {
        const resposta = await fetch(`/api/unidades/${unidadeId}/lotacao/stream`, {
          headers: { Authorization: `Bearer ${sessao.pegarToken() ?? ''}` },
          credentials: 'same-origin',
          signal: controle.signal,
        });
        if (resposta.status === 401 && (await renovarSessao())) return void conectar();
        if (!resposta.ok || !resposta.body) throw new Error(`HTTP ${resposta.status}`);

        setConectado(true);
        const leitor = resposta.body.getReader();
        const decodificador = new TextDecoder();
        let pendente = '';

        for (;;) {
          const { value, done } = await leitor.read();
          if (done) break;
          pendente += decodificador.decode(value, { stream: true });
          // Cada mensagem SSE termina com uma linha em branco
          const mensagens = pendente.split('\n\n');
          pendente = mensagens.pop() ?? '';
          for (const mensagem of mensagens) {
            const linha = mensagem.split('\n').find((l) => l.startsWith('data: '));
            if (linha) setLotacao(JSON.parse(linha.slice(6)) as Lotacao);
          }
        }
        throw new Error('conexão encerrada');
      } catch {
        if (controle.signal.aborted) return; // saiu da tela: não reconecta
        setConectado(false);
        espera = setTimeout(() => void conectar(), ESPERA_PARA_RECONECTAR_MS);
      }
    }

    void conectar();
    return () => {
      controle.abort();
      clearTimeout(espera);
    };
  }, [unidadeId]);

  return { lotacao, conectado };
}
