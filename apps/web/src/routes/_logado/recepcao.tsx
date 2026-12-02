import type { ResultadoCheckin, Unidade } from '@pulsefit/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { api, ErroApi } from '../../api/cliente';
import { useLotacaoAoVivo } from '../../api/useLotacaoAoVivo';
import { LeitorQr } from '../../componentes/LeitorQr';

export const Route = createFileRoute('/_logado/recepcao')({
  beforeLoad: ({ context }) => {
    const perfil = context.auth.usuario?.perfil;
    if (perfil !== 'RECEPCAO' && perfil !== 'ADMIN') throw redirect({ to: '/aulas' });
  },
  component: TelaRecepcao,
});

/** A unidade escolhida fica guardada neste aparelho (a recepção costuma ficar sempre na mesma) */
const CHAVE_UNIDADE = 'pulsefit:unidade-recepcao';

function lerUnidadeGuardada(): string {
  try {
    return localStorage.getItem(CHAVE_UNIDADE) ?? '';
  } catch {
    return ''; // navegador sem localStorage (ex.: aba anônima): tudo bem
  }
}

function guardarUnidade(id: string) {
  try {
    localStorage.setItem(CHAVE_UNIDADE, id);
  } catch {
    /* sem localStorage: só não lembra na próxima vez */
  }
}

function TelaRecepcao() {
  const unidades = useQuery({
    queryKey: ['unidades'],
    queryFn: () => api<Unidade[]>('/unidades'),
  });

  // A unidade: a guardada (se ainda existir) ou a primeira da lista
  const [unidadeEscolhida, setUnidadeEscolhida] = useState(lerUnidadeGuardada);
  const unidadeId = unidades.data?.some((u) => u.id === unidadeEscolhida)
    ? unidadeEscolhida
    : (unidades.data?.[0]?.id ?? null);

  const { lotacao, conectado } = useLotacaoAoVivo(unidadeId);
  const [codigo, setCodigo] = useState('');

  // O último aluno que passou pela recepção (para mostrar e registrar a saída)
  const [ultimo, setUltimo] = useState<ResultadoCheckin | null>(null);
  const [saiu, setSaiu] = useState(false);

  const registrar = useMutation({
    mutationFn: (qr: string) =>
      api<ResultadoCheckin>('/checkins', { metodo: 'POST', corpo: { qr, unidadeId } }),
    onSuccess: (resultado) => {
      setUltimo(resultado);
      setSaiu(false);
      setCodigo('');
    },
  });

  const registrarSaida = useMutation({
    mutationFn: (checkinId: string) => api(`/checkins/${checkinId}/saida`, { metodo: 'POST' }),
    onSuccess: () => setSaiu(true),
  });

  function aoLer(qr: string) {
    if (unidadeId && !registrar.isPending) registrar.mutate(qr);
  }

  return (
    <section className="grid gap-5 p-4">
      <h1 className="text-2xl font-bold">Recepção</h1>

      {unidades.isPending && (
        <p className="text-zinc-400" role="status">
          Carregando unidades...
        </p>
      )}
      {unidades.isError && (
        <p role="alert" className="rounded-xl bg-red-950 p-4 text-red-200">
          Não foi possível carregar as unidades.
        </p>
      )}

      {unidadeId && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm text-zinc-300">
              Unidade
              <select
                value={unidadeId}
                onChange={(e) => {
                  setUnidadeEscolhida(e.target.value);
                  guardarUnidade(e.target.value);
                  setUltimo(null);
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100"
              >
                {unidades.data?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </select>
            </label>

            {/* 📡 Lotação ao vivo */}
            <div className="grid content-center gap-1 rounded-2xl border border-zinc-800 bg-zinc-900 p-3">
              <span className="flex items-center gap-2 text-sm text-zinc-400">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${conectado ? 'bg-green-500' : 'bg-zinc-600'}`}
                />
                Lotação {conectado ? 'ao vivo' : '(conectando...)'}
              </span>
              <span className="text-2xl font-bold" aria-live="polite">
                {lotacao ? `${lotacao.lotacao} de ${lotacao.capacidadeMaxima} pessoas` : '—'}
              </span>
            </div>
          </div>

          {/* 📷 Câmera */}
          <LeitorQr aoLer={aoLer} pausado={registrar.isPending} />

          {/* ⌨️ Sem câmera: colar o código */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (codigo.trim()) aoLer(codigo.trim());
            }}
            className="flex items-end gap-2"
          >
            <label className="grid flex-1 gap-1 text-sm text-zinc-300">
              Código do QR
              <input
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="cole aqui se a câmera não funcionar"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100"
              />
            </label>
            <button
              type="submit"
              disabled={registrar.isPending}
              className="rounded-lg bg-zinc-700 px-3 py-2 text-sm font-semibold text-white hover:bg-zinc-600 disabled:opacity-60"
            >
              Registrar entrada
            </button>
          </form>

          {registrar.isPending && (
            <p className="text-zinc-400" role="status">
              Conferindo...
            </p>
          )}

          {registrar.isError && (
            <p
              role="alert"
              className="rounded-2xl bg-red-950 p-4 text-lg font-semibold text-red-200"
            >
              🚫 Entrada recusada:{' '}
              {registrar.error instanceof ErroApi
                ? registrar.error.message
                : 'não foi possível conferir. Tente de novo.'}
            </p>
          )}

          {ultimo && !registrar.isError && (
            <div
              role="status"
              aria-label="Resultado do check-in"
              className="grid gap-2 rounded-2xl bg-green-950 p-4 text-green-100"
            >
              {saiu ? (
                <p className="text-lg font-semibold">🚶 Saída registrada: {ultimo.aluno.nome}</p>
              ) : (
                <>
                  <p className="text-lg font-semibold">✅ Entrada liberada: {ultimo.aluno.nome}</p>
                  {ultimo.presencas.map((p) => (
                    <p key={p.aulaId} className="text-sm">
                      🏋️ Presença confirmada: {p.modalidade}
                    </p>
                  ))}
                  <button
                    type="button"
                    onClick={() => registrarSaida.mutate(ultimo.checkin.id)}
                    disabled={registrarSaida.isPending}
                    className="justify-self-start rounded-lg border border-green-700 px-3 py-1.5 text-sm hover:bg-green-900 disabled:opacity-60"
                  >
                    Registrar saída
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
