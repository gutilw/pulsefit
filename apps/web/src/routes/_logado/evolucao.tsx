import type { EvolucaoCarga, Exercicio } from '@pulsefit/contracts';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { api } from '../../api/cliente';
import { GraficoDeLinha } from '../../componentes/graficos/GraficoDeLinha';

export const Route = createFileRoute('/_logado/evolucao')({
  // A evolução é do próprio aluno (a API também garante: aluno só vê o dele)
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'ALUNO') throw redirect({ to: '/aulas' });
  },
  component: TelaEvolucao,
});

/** "2026-11-30" → "30/11" */
const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

function TelaEvolucao() {
  const [escolhido, setEscolhido] = useState('');

  const exercicios = useQuery({
    queryKey: ['relatorios', 'exercicios-feitos'],
    queryFn: () => api<Exercicio[]>('/relatorios/exercicios-feitos'),
  });
  // Sem escolha ainda: o primeiro da lista
  const exercicioId = escolhido || exercicios.data?.[0]?.id || '';

  const evolucao = useQuery({
    queryKey: ['relatorios', 'evolucao-carga', exercicioId],
    queryFn: () => api<EvolucaoCarga>(`/relatorios/evolucao-carga?exercicioId=${exercicioId}`),
    enabled: exercicioId !== '',
  });

  // O recorde: a maior carga de todos os treinos daquele exercício
  const recorde = evolucao.data?.pontos.reduce(
    (melhor, p) => (p.cargaMaximaKg > melhor.cargaMaximaKg ? p : melhor),
    evolucao.data.pontos[0]!,
  );

  return (
    <section className="grid gap-5 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">Minha evolução</h1>
        <Link to="/treino" className="text-sm text-green-400 underline">
          Voltar ao treino
        </Link>
      </div>

      {exercicios.isPending && <p className="text-zinc-400">Carregando...</p>}
      {exercicios.isError && (
        <p role="alert" className="text-red-300">
          Não foi possível carregar seus exercícios.
        </p>
      )}
      {exercicios.isSuccess && exercicios.data.length === 0 && (
        <p className="text-zinc-400">
          Você ainda não registrou nenhum treino. Faça o primeiro na aba Treino! 💪
        </p>
      )}

      {exercicios.isSuccess && exercicios.data.length > 0 && (
        <label className="grid gap-1 text-sm">
          Exercício
          <select
            value={exercicioId}
            onChange={(e) => setEscolhido(e.target.value)}
            className="rounded-md bg-zinc-800 px-2 py-2 text-zinc-100"
          >
            {exercicios.data.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </label>
      )}

      {evolucao.isError && (
        <p role="alert" className="text-red-300">
          Não foi possível carregar o gráfico.
        </p>
      )}

      {evolucao.data && (
        <div className="grid gap-4 rounded-xl bg-zinc-900 p-4">
          <GraficoDeLinha
            titulo={`${evolucao.data.exercicio.nome}: maior carga de cada treino`}
            unidade="kg"
            pontos={evolucao.data.pontos.map((p) => ({
              rotulo: diaMes(p.dia),
              valor: p.cargaMaximaKg,
              detalhe: `${p.repeticoes} repetições`,
            }))}
          />
          {recorde && (
            <p className="text-sm text-zinc-300">
              🏆 Recorde: <strong>{recorde.cargaMaximaKg.toLocaleString('pt-BR')} kg</strong> (
              {recorde.repeticoes} repetições) em {diaMes(recorde.dia)} ·{' '}
              {evolucao.data.pontos.length} treinos
            </p>
          )}
        </div>
      )}
    </section>
  );
}
