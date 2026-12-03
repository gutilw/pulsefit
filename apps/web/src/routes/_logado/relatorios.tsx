import type {
  Inadimplencia,
  ModalidadeProcurada,
  Ocupacao,
  Picos,
  Unidade,
} from '@pulsefit/contracts';
import { formatarReais } from '@pulsefit/domain';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { api } from '../../api/cliente';
import { GraficoDeBarras } from '../../componentes/graficos/GraficoDeBarras';
import { MapaDeCalor } from '../../componentes/graficos/MapaDeCalor';

export const Route = createFileRoute('/_logado/relatorios')({
  // Só o ADMIN vê os relatórios (quem protege de verdade é a API, com @Perfis)
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'ADMIN') throw redirect({ to: '/aulas' });
  },
  component: TelaRelatorios,
});

const PERIODOS = [7, 30, 90] as const;

/** 0.756 → "76%" */
const porcento = (fracao: number) => `${Math.round(fracao * 100)}%`;

/** Um "cartão" de relatório, com os estados de carregando e erro */
function Cartao({
  titulo,
  carregando,
  erro,
  children,
}: {
  titulo: string;
  carregando: boolean;
  erro: boolean;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-3 rounded-xl bg-zinc-900 p-4" aria-label={titulo}>
      <h2 className="font-semibold">{titulo}</h2>
      {carregando && <p className="text-sm text-zinc-400">Carregando...</p>}
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          Não foi possível carregar este relatório.
        </p>
      )}
      {!carregando && !erro && children}
    </section>
  );
}

function TelaRelatorios() {
  const [dias, setDias] = useState<(typeof PERIODOS)[number]>(30);
  const [unidadeEscolhida, setUnidadeEscolhida] = useState('');

  const unidades = useQuery({
    queryKey: ['unidades'],
    queryFn: () => api<Unidade[]>('/unidades'),
  });
  // Sem escolha ainda: a primeira unidade
  const unidadeId = unidadeEscolhida || unidades.data?.[0]?.id || '';

  const inadimplencia = useQuery({
    queryKey: ['relatorios', 'inadimplencia'],
    queryFn: () => api<Inadimplencia>('/relatorios/inadimplencia'),
  });
  const picos = useQuery({
    queryKey: ['relatorios', 'picos', unidadeId],
    queryFn: () => api<Picos>(`/relatorios/picos?unidadeId=${unidadeId}&semanas=8`),
    enabled: unidadeId !== '',
  });
  const modalidades = useQuery({
    queryKey: ['relatorios', 'modalidades', dias],
    queryFn: () => api<ModalidadeProcurada[]>(`/relatorios/modalidades?dias=${dias}`),
  });
  const ocupacao = useQuery({
    queryKey: ['relatorios', 'ocupacao', dias],
    queryFn: () => api<Ocupacao>(`/relatorios/ocupacao?dias=${dias}`),
  });

  return (
    <div className="grid gap-5 p-4">
      <h1 className="text-2xl font-bold">Relatórios</h1>

      {/* Inadimplência: dois números grandes */}
      <Cartao
        titulo="Inadimplência"
        carregando={inadimplencia.isPending}
        erro={inadimplencia.isError}
      >
        {inadimplencia.data && (
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-sm text-zinc-400">Em atraso</dt>
              <dd className="text-2xl font-bold">
                {formatarReais(inadimplencia.data.valorEmAbertoCentavos)}
              </dd>
              <dd className="text-xs text-zinc-500">
                {inadimplencia.data.mensalidadesVencidas} mensalidades vencidas
              </dd>
            </div>
            <div>
              <dt className="text-sm text-zinc-400">Alunos suspensos</dt>
              <dd className="text-2xl font-bold">
                {inadimplencia.data.percentualSuspensos.toLocaleString('pt-BR')}%
              </dd>
              <dd className="text-xs text-zinc-500">
                {inadimplencia.data.alunosSuspensos} de {inadimplencia.data.alunosComAssinatura}
              </dd>
            </div>
          </dl>
        )}
      </Cartao>

      {/* Horários de pico: escolhe a unidade */}
      <Cartao titulo="Horários de pico" carregando={picos.isPending} erro={picos.isError}>
        <label className="grid gap-1 text-sm">
          Unidade
          <select
            value={unidadeId}
            onChange={(e) => setUnidadeEscolhida(e.target.value)}
            className="rounded-md bg-zinc-800 px-2 py-1.5"
          >
            {unidades.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </select>
        </label>
        {picos.data && (
          <MapaDeCalor
            titulo="Entradas nas últimas 8 semanas (horário de Brasília)"
            celulas={picos.data.celulas}
          />
        )}
      </Cartao>

      {/* Período dos relatórios de aulas */}
      <div role="group" aria-label="Período" className="flex gap-2">
        {PERIODOS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={dias === p}
            onClick={() => setDias(p)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              dias === p ? 'bg-green-700 text-white' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {p} dias
          </button>
        ))}
      </div>

      <Cartao
        titulo="Modalidades mais procuradas"
        carregando={modalidades.isPending}
        erro={modalidades.isError}
      >
        <GraficoDeBarras
          titulo={`Reservas nos últimos ${dias} dias (e as próximas)`}
          formatar={(v) => `${v} reservas`}
          barras={(modalidades.data ?? []).map((m) => ({
            rotulo: m.nome,
            valor: m.reservas,
            ...(m.naFila > 0 ? { detalhe: `${m.naFila} na fila` } : {}),
          }))}
        />
      </Cartao>

      <Cartao titulo="Ocupação das aulas" carregando={ocupacao.isPending} erro={ocupacao.isError}>
        <GraficoDeBarras
          titulo="Por modalidade"
          formatar={porcento}
          maximo={1}
          barras={(ocupacao.data?.porModalidade ?? []).map((o) => ({
            rotulo: o.nome,
            valor: o.ocupacaoMedia,
            detalhe: `${o.aulas} aulas`,
          }))}
        />
        <GraficoDeBarras
          titulo="Por instrutor"
          formatar={porcento}
          maximo={1}
          barras={(ocupacao.data?.porInstrutor ?? []).map((o) => ({
            rotulo: o.nome,
            valor: o.ocupacaoMedia,
            detalhe: `${o.aulas} aulas`,
          }))}
        />
      </Cartao>
    </div>
  );
}
