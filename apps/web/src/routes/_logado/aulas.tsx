import type { AulaNaGrade, Reserva } from '@pulsefit/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { api, ErroApi } from '../../api/cliente';
import { useAuth } from '../../auth/AuthProvider';
import {
  agruparPorDia,
  formatarDia,
  formatarHora,
  formatarVagas,
  NOMES_DOS_NIVEIS,
  ordinal,
} from '../../utils/formatar';

export const Route = createFileRoute('/_logado/aulas')({
  component: TelaAulas,
});

function TelaAulas() {
  // Busca a grade na API (e guarda em cache com o nome 'aulas')
  const grade = useQuery({
    queryKey: ['aulas'],
    queryFn: () => api<AulaNaGrade[]>('/aulas'),
  });

  return (
    <section className="grid gap-6 p-4">
      <h1 className="text-2xl font-bold">Aulas</h1>

      {grade.isPending && (
        <p className="text-zinc-400" role="status">
          Carregando aulas...
        </p>
      )}

      {grade.isError && (
        <div role="alert" className="grid gap-3 rounded-xl bg-red-950 p-4 text-red-200">
          <p>Não foi possível carregar as aulas.</p>
          <button
            type="button"
            onClick={() => void grade.refetch()}
            className="justify-self-start rounded-lg bg-red-800 px-3 py-1 text-sm font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {grade.isSuccess && grade.data.length === 0 && (
        <p className="text-zinc-400">Nenhuma aula nos próximos 7 dias.</p>
      )}

      {grade.isSuccess &&
        agruparPorDia(grade.data).map((grupo) => (
          <div key={grupo.dia} className="grid gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
              {formatarDia(grupo.itens[0]!.inicio)}
            </h2>
            {grupo.itens.map((aula) => (
              <CartaoAula key={aula.id} aula={aula} />
            ))}
          </div>
        ))}
    </section>
  );
}

/** O "cartão" de uma aula, com o botão de reservar */
function CartaoAula({ aula }: { aula: AulaNaGrade }) {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const lotada = aula.vagasRestantes <= 0;

  // Reservar: manda o pedido e, se der certo, recarrega a grade (as vagas mudaram)
  const reservar = useMutation({
    mutationFn: () => api<Reserva>(`/aulas/${aula.id}/reservas`, { metodo: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['aulas'] }),
  });

  const idTitulo = `aula-${aula.id}`;

  return (
    <article
      aria-labelledby={idTitulo}
      className="grid gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={idTitulo} className="text-lg font-semibold">
            {aula.modalidade.nome}
          </h3>
          <p className="text-sm text-zinc-400">
            {formatarHora(aula.inicio)} – {formatarHora(aula.fim)} · {aula.instrutor.nome} ·{' '}
            {aula.sala.nome}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
          {NOMES_DOS_NIVEIS[aula.modalidade.nivel]}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <span
          className={lotada ? 'text-sm font-semibold text-amber-400' : 'text-sm text-green-400'}
        >
          {formatarVagas(aula.vagasRestantes)}
        </span>

        {usuario?.perfil === 'ALUNO' && !reservar.isSuccess && (
          <button
            type="button"
            onClick={() => reservar.mutate()}
            disabled={reservar.isPending}
            className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-500"
          >
            {reservar.isPending ? 'Reservando...' : lotada ? 'Entrar na fila' : 'Reservar'}
          </button>
        )}
      </div>

      {reservar.isSuccess && (
        <p role="status" className="rounded-lg bg-green-950 px-3 py-2 text-sm text-green-300">
          {reservar.data.status === 'CONFIRMADA'
            ? 'Reserva confirmada!'
            : `Aula lotada: você é o ${ordinal(reservar.data.posicaoNaFila ?? 1)} da fila.`}
        </p>
      )}

      {reservar.isError && (
        <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">
          {reservar.error instanceof ErroApi
            ? reservar.error.message
            : 'Não foi possível reservar. Tente de novo.'}
        </p>
      )}
    </article>
  );
}
