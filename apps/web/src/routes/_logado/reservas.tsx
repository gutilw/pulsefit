import type { MinhaReserva, ResultadoCancelamento } from '@pulsefit/contracts';
import { statusAoCancelar } from '@pulsefit/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { api, ErroApi } from '../../api/cliente';
import { agruparPorDia, formatarDia, formatarHora, ordinal } from '../../utils/formatar';
import { ConviteNotificacoes } from '../../componentes/ConviteNotificacoes';

export const Route = createFileRoute('/_logado/reservas')({
  component: TelaReservas,
});

/** O texto do aviso depois de cancelar */
function avisoDoCancelamento(resultado: ResultadoCancelamento): string {
  let aviso =
    resultado.reserva.status === 'FALTA'
      ? 'Cancelada em cima da hora: contou como falta.'
      : 'Reserva cancelada.';
  if (resultado.bloqueadoAte) {
    const ate = new Date(resultado.bloqueadoAte).toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
    });
    aviso += ` Você não poderá reservar até ${ate}.`;
  }
  return aviso;
}

function TelaReservas() {
  const reservas = useQuery({
    queryKey: ['reservas'],
    queryFn: () => api<MinhaReserva[]>('/reservas/minhas'),
  });

  // O aviso fica na TELA (e não no cartão), porque o cartão some depois de cancelar
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <section className="grid gap-6 p-4">
      <h1 className="text-2xl font-bold">Minhas reservas</h1>

      {aviso && (
        <p role="status" className="rounded-lg bg-zinc-800 px-3 py-2 text-sm text-zinc-100">
          {aviso}
        </p>
      )}
      {/* Momento certo de convidar: a pessoa está olhando as reservas dela */}
      {reservas.isSuccess && reservas.data.length > 0 && <ConviteNotificacoes />}

      {reservas.isPending && (
        <p className="text-zinc-400" role="status">
          Carregando suas reservas...
        </p>
      )}

      {reservas.isError && (
        <div role="alert" className="grid gap-3 rounded-xl bg-red-950 p-4 text-red-200">
          <p>Não foi possível carregar suas reservas.</p>
          <button
            type="button"
            onClick={() => void reservas.refetch()}
            className="justify-self-start rounded-lg bg-red-800 px-3 py-1 text-sm font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {reservas.isSuccess && reservas.data.length === 0 && (
        <div className="grid gap-2 text-zinc-400">
          <p>Você ainda não tem reservas.</p>
          <Link to="/aulas" className="text-green-400 underline">
            Ver aulas
          </Link>
        </div>
      )}

      {reservas.isSuccess &&
        // agruparPorDia precisa de um "inicio" no primeiro nível: pegamos o da aula
        agruparPorDia(reservas.data.map((r) => ({ ...r, inicio: r.aula.inicio }))).map((grupo) => (
          <div key={grupo.dia} className="grid gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
              {formatarDia(grupo.itens[0]!.inicio)}
            </h2>
            {grupo.itens.map((reserva) => (
              <CartaoReserva key={reserva.id} reserva={reserva} aoCancelar={setAviso} />
            ))}
          </div>
        ))}
    </section>
  );
}

function CartaoReserva({
  reserva,
  aoCancelar,
}: {
  reserva: MinhaReserva;
  aoCancelar: (aviso: string) => void;
}) {
  const queryClient = useQueryClient();
  const [confirmando, setConfirmando] = useState(false);

  const cancelar = useMutation({
    mutationFn: () => api<ResultadoCancelamento>(`/reservas/${reserva.id}`, { metodo: 'DELETE' }),
    onSuccess: (resultado) => {
      aoCancelar(avisoDoCancelamento(resultado));
      // as reservas E a grade mudaram (uma vaga pode ter sido liberada)
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
      void queryClient.invalidateQueries({ queryKey: ['aulas'] });
    },
  });

  // A MESMA regra do servidor (tarefa 26): falta menos de 2h? Vai contar como falta.
  const vaiContarFalta =
    reserva.status === 'CONFIRMADA' &&
    statusAoCancelar(new Date(reserva.aula.inicio), new Date()) === 'FALTA';

  const idTitulo = `reserva-${reserva.id}`;

  return (
    <article
      aria-labelledby={idTitulo}
      className="grid gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={idTitulo} className="text-lg font-semibold">
            {reserva.aula.modalidade.nome}
          </h3>
          <p className="text-sm text-zinc-400">
            {formatarHora(reserva.aula.inicio)} – {formatarHora(reserva.aula.fim)} ·{' '}
            {reserva.aula.instrutor.nome} · {reserva.aula.sala.nome}
          </p>
        </div>
        {reserva.status === 'CONFIRMADA' ? (
          <span className="shrink-0 rounded-full bg-green-900 px-2 py-0.5 text-xs font-semibold text-green-200">
            Confirmada
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-amber-900 px-2 py-0.5 text-xs font-semibold text-amber-200">
            Na fila: {ordinal(reserva.posicaoNaFila ?? 1)}
          </span>
        )}
      </div>

      {vaiContarFalta && (
        <p className="text-sm text-amber-400">
          Faltam menos de 2h: cancelar agora conta como falta.
        </p>
      )}

      {!confirmando ? (
        <button
          type="button"
          onClick={() => setConfirmando(true)}
          className="justify-self-start rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-green-500"
        >
          Cancelar reserva
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Tem certeza?</span>
          <button
            type="button"
            onClick={() => cancelar.mutate()}
            disabled={cancelar.isPending}
            className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            {cancelar.isPending ? 'Cancelando...' : 'Sim, cancelar'}
          </button>
          <button
            type="button"
            onClick={() => setConfirmando(false)}
            disabled={cancelar.isPending}
            className="rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-green-500"
          >
            Voltar
          </button>
        </div>
      )}

      {cancelar.isError && (
        <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">
          {cancelar.error instanceof ErroApi
            ? cancelar.error.message
            : 'Não foi possível cancelar. Tente de novo.'}
        </p>
      )}
    </article>
  );
}
