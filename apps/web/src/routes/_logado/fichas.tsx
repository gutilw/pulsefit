import type { AlunoResumo, Exercicio, Ficha } from '@pulsefit/contracts';
import { hojeEmBrasilia } from '@pulsefit/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { api, ErroApi } from '../../api/cliente';
import { EditorDeFicha, type FichaPreenchida } from '../../componentes/EditorDeFicha';

export const Route = createFileRoute('/_logado/fichas')({
  // Só o INSTRUTOR monta fichas (quem protege de verdade é a API, com @Perfis)
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'INSTRUTOR') throw redirect({ to: '/aulas' });
  },
  component: TelaFichas,
});

/** O que a tela está mostrando: a lista, o formulário de ficha nova ou o de edição */
type Modo = { tipo: 'lista' } | { tipo: 'nova' } | { tipo: 'editar'; ficha: Ficha };

/** "2026-12-31" → "31/12/2026" */
const dataBr = (data: string) => data.split('-').reverse().join('/');

function TelaFichas() {
  const queryClient = useQueryClient();
  const [alunoId, setAlunoId] = useState('');
  const [modo, setModo] = useState<Modo>({ tipo: 'lista' });
  const [aviso, setAviso] = useState<string | null>(null);

  const alunos = useQuery({
    queryKey: ['alunos', 'resumo'],
    queryFn: () => api<AlunoResumo[]>('/alunos/resumo'),
  });
  const exercicios = useQuery({
    queryKey: ['exercicios'],
    queryFn: () => api<Exercicio[]>('/exercicios'),
  });
  const fichas = useQuery({
    queryKey: ['fichas', 'do-aluno', alunoId],
    queryFn: () => api<Ficha[]>(`/fichas?alunoId=${alunoId}`),
    enabled: alunoId !== '', // só busca depois de escolher o aluno
  });

  const salvar = useMutation({
    mutationFn: (dados: FichaPreenchida) => {
      const { nome, ...versao } = dados;
      return modo.tipo === 'editar'
        ? api<Ficha>(`/fichas/${modo.ficha.id}/versoes`, { metodo: 'POST', corpo: versao })
        : api<Ficha>('/fichas', { metodo: 'POST', corpo: { alunoId, nome, ...versao } });
    },
    onSuccess: async (ficha) => {
      await queryClient.invalidateQueries({ queryKey: ['fichas', 'do-aluno', alunoId] });
      setModo({ tipo: 'lista' });
      setAviso(`✅ ${ficha.nome} salva (versão ${ficha.versao.numero}).`);
    },
  });

  function trocarAluno(id: string) {
    setAlunoId(id);
    setModo({ tipo: 'lista' });
    setAviso(null);
  }

  function abrir(novoModo: Modo) {
    salvar.reset(); // limpa o erro do último salvamento
    setAviso(null);
    setModo(novoModo);
  }

  return (
    <section className="grid gap-5 p-4">
      <h1 className="text-2xl font-bold">Fichas de treino</h1>

      {alunos.isError && (
        <p role="alert" className="text-red-300">
          Não foi possível carregar os alunos.
        </p>
      )}

      <label className="grid gap-1 text-sm">
        Aluno
        <select
          value={alunoId}
          onChange={(e) => trocarAluno(e.target.value)}
          disabled={!alunos.isSuccess}
          className="rounded-md bg-zinc-800 px-2 py-2 text-zinc-100"
        >
          <option value="">{alunos.isPending ? 'Carregando...' : 'Escolha o aluno...'}</option>
          {alunos.data?.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome}
            </option>
          ))}
        </select>
      </label>

      {aviso && (
        <p role="status" className="rounded-lg bg-green-950 px-3 py-2 text-sm text-green-200">
          {aviso}
        </p>
      )}

      {alunoId && modo.tipo === 'lista' && (
        <div className="grid gap-3">
          {fichas.isPending && <p className="text-zinc-400">Carregando fichas...</p>}
          {fichas.isError && (
            <p role="alert" className="text-red-300">
              Não foi possível carregar as fichas.
            </p>
          )}
          {fichas.isSuccess && fichas.data.length === 0 && (
            <p className="text-zinc-400">Este aluno ainda não tem fichas.</p>
          )}

          <ul className="grid gap-2">
            {fichas.data?.map((f) => {
              const vencida = f.versao.validaAte < hojeEmBrasilia();
              return (
                <li
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 p-3"
                >
                  <div>
                    <p className="font-semibold">{f.nome}</p>
                    <p className="text-sm text-zinc-400">
                      Versão {f.versao.numero} · {f.versao.itens.length} exercícios · válida até{' '}
                      {dataBr(f.versao.validaAte)}
                      {vencida && <span className="ml-2 text-amber-400">(vencida)</span>}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => abrir({ tipo: 'editar', ficha: f })}
                    aria-label={`Editar ${f.nome}`}
                    className="rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-semibold"
                  >
                    Editar
                  </button>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={() => abrir({ tipo: 'nova' })}
            disabled={!exercicios.isSuccess}
            className="justify-self-start rounded-lg bg-green-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            + Nova ficha
          </button>
        </div>
      )}

      {alunoId && modo.tipo !== 'lista' && exercicios.isSuccess && (
        <EditorDeFicha
          // key: trocar de ficha recomeça o formulário
          key={modo.tipo === 'editar' ? modo.ficha.id : 'nova'}
          exercicios={exercicios.data}
          {...(modo.tipo === 'editar' ? { ficha: modo.ficha } : {})}
          salvando={salvar.isPending}
          erroDaApi={
            salvar.error instanceof ErroApi
              ? salvar.error.message
              : salvar.error
                ? 'Não foi possível salvar. Confira a internet e tente de novo.'
                : null
          }
          aoSalvar={(dados) => salvar.mutate(dados)}
          aoCancelar={() => abrir({ tipo: 'lista' })}
        />
      )}
    </section>
  );
}
