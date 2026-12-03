import type { AlunoDaTurma, AulaDoInstrutor, Turma } from '@pulsefit/contracts';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { api } from '../../api/cliente';
import { agruparPorDia, formatarDia, formatarHora } from '../../utils/formatar';

export const Route = createFileRoute('/_logado/turmas')({
  // As turmas são do instrutor logado (a API também confere)
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'INSTRUTOR') throw redirect({ to: '/aulas' });
  },
  component: TelaTurmas,
});

/** Como cada situação aparece na lista de alunos */
function situacao(aluno: AlunoDaTurma) {
  switch (aluno.status) {
    case 'PRESENTE':
      return { texto: 'Presente', cor: 'bg-green-900 text-green-200' };
    case 'FALTA':
      return { texto: 'Faltou', cor: 'bg-red-950 text-red-200' };
    case 'ESPERA':
      return { texto: `${aluno.posicaoNaFila}º da fila`, cor: 'bg-amber-950 text-amber-200' };
    default:
      return { texto: 'Confirmado', cor: 'bg-zinc-800 text-zinc-200' };
  }
}

function TelaTurmas() {
  const aulas = useQuery({
    queryKey: ['turmas'],
    queryFn: () => api<AulaDoInstrutor[]>('/turmas'),
  });

  return (
    <section className="grid gap-5 p-4">
      <h1 className="text-2xl font-bold">Minhas turmas</h1>

      {aulas.isPending && <p className="text-zinc-400">Carregando suas aulas...</p>}
      {aulas.isError && (
        <div role="alert" className="grid gap-3 rounded-xl bg-red-950 p-4 text-red-200">
          <p>Não foi possível carregar suas aulas.</p>
          <button
            type="button"
            onClick={() => void aulas.refetch()}
            className="justify-self-start rounded-lg bg-red-800 px-3 py-1 text-sm font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      )}
      {aulas.isSuccess && aulas.data.length === 0 && (
        <p className="text-zinc-400">Você não tem aulas nos próximos 7 dias.</p>
      )}

      {aulas.isSuccess &&
        agruparPorDia(aulas.data).map((grupo) => (
          <div key={grupo.dia} className="grid gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
              {formatarDia(grupo.itens[0]!.inicio)}
            </h2>
            {grupo.itens.map((aula) => (
              <CartaoTurma key={aula.id} aula={aula} />
            ))}
          </div>
        ))}
    </section>
  );
}

function CartaoTurma({ aula }: { aula: AulaDoInstrutor }) {
  const [aberto, setAberto] = useState(false);
  // Só busca os alunos quando o instrutor abre o cartão
  const turma = useQuery({
    queryKey: ['turmas', aula.id],
    queryFn: () => api<Turma>(`/turmas/${aula.id}`),
    enabled: aberto,
  });
  const idLista = `alunos-${aula.id}`;

  return (
    <article
      aria-label={`${aula.modalidade.nome} às ${formatarHora(aula.inicio)}`}
      className="grid gap-3 rounded-xl bg-zinc-900 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{aula.modalidade.nome}</h3>
          <p className="text-sm text-zinc-400">
            {formatarHora(aula.inicio)} – {formatarHora(aula.fim)} · {aula.sala.nome}
          </p>
        </div>
        <p className="text-right text-sm">
          <span className="font-semibold">
            {aula.vagasOcupadas}/{aula.vagas}
          </span>{' '}
          vagas
          {aula.naFila > 0 && <span className="block text-amber-400">{aula.naFila} na fila</span>}
        </p>
      </div>

      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={idLista}
        onClick={() => setAberto(!aberto)}
        className="justify-self-start rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-semibold"
      >
        {aberto ? 'Esconder alunos' : 'Ver alunos'}
      </button>

      {aberto && (
        <div id={idLista}>
          {turma.isPending && <p className="text-sm text-zinc-400">Carregando alunos...</p>}
          {turma.isError && (
            <p role="alert" className="text-sm text-red-300">
              Não foi possível carregar os alunos.
            </p>
          )}
          {turma.isSuccess && turma.data.alunos.length === 0 && (
            <p className="text-sm text-zinc-400">Ninguém reservou ainda.</p>
          )}
          {turma.isSuccess && turma.data.alunos.length > 0 && (
            <ul className="grid gap-1.5">
              {turma.data.alunos.map((aluno) => {
                const { texto, cor } = situacao(aluno);
                return (
                  <li
                    key={aluno.reservaId}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span>{aluno.nome}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cor}`}>
                      {texto}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
