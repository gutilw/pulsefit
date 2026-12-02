import type { MeuSegredoQr } from '@pulsefit/contracts';
import {
  conteudoDoQr,
  gerarCodigoQr,
  janelaDoQr,
  PASSO_DO_QR_SEGUNDOS,
  segundosParaTrocarCodigo,
} from '@pulsefit/domain';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { api } from '../../api/cliente';

export const Route = createFileRoute('/_logado/meu-qr')({
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'ALUNO') throw redirect({ to: '/aulas' });
  },
  component: TelaMeuQr,
});

/** Desenha o QR como imagem SVG (nítida em qualquer tela) */
async function desenharQr(texto: string): Promise<string> {
  const svg = await QRCode.toString(texto, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

function TelaMeuQr() {
  // O segredo vem da API uma vez só; depois o celular gera os códigos SOZINHO (até sem internet)
  const segredo = useQuery({
    queryKey: ['segredo-qr'],
    queryFn: () => api<MeuSegredoQr>('/qr/meu-segredo'),
    staleTime: Infinity,
  });

  // O relógio da tela: "bate" a cada segundo
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const relogio = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(relogio); // desliga o relógio quando sair da tela
  }, []);

  // O QR só muda quando muda a "janela" de 30 segundos
  const janela = janelaDoQr(agora);
  const [qr, setQr] = useState<{ conteudo: string; imagem: string } | null>(null);

  useEffect(() => {
    if (!segredo.data) return;
    const { alunoId, segredo: chave } = segredo.data;
    let cancelado = false;
    void (async () => {
      const codigo = await gerarCodigoQr(chave, new Date(janela * PASSO_DO_QR_SEGUNDOS * 1000));
      const conteudo = conteudoDoQr(alunoId, codigo);
      const imagem = await desenharQr(conteudo);
      if (!cancelado) setQr({ conteudo, imagem });
    })();
    return () => {
      cancelado = true; // se a janela mudou no meio do caminho, ignora o resultado velho
    };
  }, [segredo.data, janela]);

  const faltam = segundosParaTrocarCodigo(agora);

  return (
    <section className="grid justify-items-center gap-6 p-4 text-center">
      <h1 className="text-2xl font-bold">Meu QR</h1>

      {segredo.isPending && (
        <p className="text-zinc-400" role="status">
          Gerando seu QR...
        </p>
      )}

      {segredo.isError && (
        <div role="alert" className="grid gap-3 rounded-xl bg-red-950 p-4 text-red-200">
          <p>Não foi possível gerar seu QR.</p>
          <button
            type="button"
            onClick={() => void segredo.refetch()}
            className="justify-self-center rounded-lg bg-red-800 px-3 py-1 text-sm font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {qr && (
        <>
          <p className="text-zinc-400">Mostre este código na recepção para entrar.</p>
          <img
            src={qr.imagem}
            alt="QR Code de check-in"
            data-conteudo={qr.conteudo}
            className="w-full max-w-72 rounded-2xl bg-white p-3"
          />
          <div className="grid w-full max-w-72 gap-2">
            <p className="text-sm text-zinc-300">Muda em {faltam} s</p>
            {/* barrinha que vai esvaziando até o código trocar */}
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800" aria-hidden="true">
              <div
                className="h-full bg-green-500 transition-[width] duration-1000 ease-linear"
                style={{ width: `${(faltam / PASSO_DO_QR_SEGUNDOS) * 100}%` }}
              />
            </div>
          </div>
          <p className="max-w-72 text-xs text-zinc-500">
            🔒 O código muda a cada 30 segundos: um print não serve para entrar.
          </p>
          {/* Só no modo de desenvolvimento (pnpm dev): para testar a recepção no mesmo computador,
              já que a webcam não consegue ler a própria tela. Na versão final, isto não existe. */}
          {import.meta.env.DEV && (
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(qr.conteudo)}
              className="rounded-lg border border-dashed border-zinc-600 px-3 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800"
            >
              📋 Copiar código (só para testes)
            </button>
          )}
        </>
      )}
    </section>
  );
}
