import type {
  FormaPagamento,
  Mensalidade,
  MinhaAssinatura,
  Plano,
  Unidade,
} from '@pulsefit/contracts';
import { calcularMensalidade, formatarReais, hojeEmBrasilia } from '@pulsefit/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { api, ErroApi } from '../../api/cliente';
import { diaDoBanco, formatarDataDoBanco } from '../../utils/formatar';

export const Route = createFileRoute('/_logado/plano')({
  component: TelaPlano,
});

const FORMAS: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: 'PIX', rotulo: 'PIX' },
  { valor: 'BOLETO', rotulo: 'Boleto' },
  { valor: 'CARTAO', rotulo: 'Cartão' },
];

/** Como mostrar cada situação da assinatura */
const SITUACAO = {
  PENDENTE: { texto: 'Aguardando o 1º pagamento', cor: 'bg-amber-900 text-amber-200' },
  ATIVA: { texto: 'Ativa', cor: 'bg-green-900 text-green-200' },
  SUSPENSA: { texto: 'Suspensa por atraso', cor: 'bg-red-900 text-red-200' },
  CANCELADA: { texto: 'Cancelada', cor: 'bg-zinc-800 text-zinc-300' },
} as const;

const mensagemDeErro = (erro: unknown, padrao: string) =>
  erro instanceof ErroApi ? erro.message : padrao;

function TelaPlano() {
  const minha = useQuery({
    queryKey: ['assinatura'],
    queryFn: () => api<MinhaAssinatura>('/assinaturas/minha'),
  });

  return (
    <section className="grid gap-6 p-4">
      <h1 className="text-2xl font-bold">Meu plano</h1>

      {minha.isPending && (
        <p className="text-zinc-400" role="status">
          Carregando seu plano...
        </p>
      )}

      {minha.isError && (
        <div role="alert" className="grid gap-3 rounded-xl bg-red-950 p-4 text-red-200">
          <p>Não foi possível carregar seu plano.</p>
          <button
            type="button"
            onClick={() => void minha.refetch()}
            className="justify-self-start rounded-lg bg-red-800 px-3 py-1 text-sm font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {/* Tem assinatura? Mostra o painel. Não tem? Mostra a escolha de plano. */}
      {minha.isSuccess &&
        (minha.data ? <PainelAssinatura assinatura={minha.data} /> : <ContratarPlano />)}
    </section>
  );
}

/** Formulário para escolher plano, unidade e forma de pagamento */
function ContratarPlano() {
  const queryClient = useQueryClient();
  const planos = useQuery({ queryKey: ['planos'], queryFn: () => api<Plano[]>('/planos') });
  const unidades = useQuery({
    queryKey: ['unidades'],
    queryFn: () => api<Unidade[]>('/unidades'),
  });

  const [planoId, setPlanoId] = useState('');
  const [unidadeEscolhida, setUnidadeEscolhida] = useState('');
  const [forma, setForma] = useState<FormaPagamento>('PIX');

  // Se a pessoa não mexer no seletor, vale a primeira unidade da lista
  const unidadeId = unidadeEscolhida || unidades.data?.[0]?.id || '';

  const contratar = useMutation({
    mutationFn: () =>
      api('/assinaturas', {
        metodo: 'POST',
        corpo: { planoId, unidadeId, formaPagamento: forma },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assinatura'] }),
  });

  if (planos.isPending || unidades.isPending) {
    return (
      <p className="text-zinc-400" role="status">
        Carregando planos...
      </p>
    );
  }
  if (planos.isError || unidades.isError) {
    return (
      <p role="alert" className="rounded-xl bg-red-950 p-4 text-red-200">
        Não foi possível carregar os planos.
      </p>
    );
  }

  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault();
        contratar.mutate();
      }}
      className="grid gap-5"
    >
      <h2 className="text-lg font-semibold">Escolha seu plano</h2>

      <fieldset className="grid gap-3">
        <legend className="sr-only">Plano</legend>
        {planos.data.map((plano) => (
          <label
            key={plano.id}
            className="flex cursor-pointer items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 has-[:checked]:border-green-500"
          >
            <input
              type="radio"
              name="plano"
              value={plano.id}
              checked={planoId === plano.id}
              onChange={() => setPlanoId(plano.id)}
              className="mt-1 accent-green-500"
            />
            <span className="grid gap-1">
              <span className="font-semibold">{plano.nome}</span>
              <span className="text-sm text-zinc-400">
                {formatarReais(plano.valorMensalCentavos)}/mês ·{' '}
                {plano.duracaoMeses === 1 ? '1 mês' : `${plano.duracaoMeses} meses`} ·{' '}
                {plano.limiteAulasSemana === null
                  ? 'aulas ilimitadas'
                  : `${plano.limiteAulasSemana} aulas por semana`}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <label className="grid gap-1 text-sm text-zinc-300">
        Unidade
        <select
          value={unidadeId}
          onChange={(evento) => setUnidadeEscolhida(evento.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100"
        >
          {unidades.data.map((unidade) => (
            <option key={unidade.id} value={unidade.id}>
              {unidade.nome}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm text-zinc-300">Forma de pagamento</legend>
        <div className="flex gap-2">
          {FORMAS.map((f) => (
            <label
              key={f.valor}
              className="flex-1 cursor-pointer rounded-lg border border-zinc-700 px-3 py-2 text-center text-sm has-[:checked]:border-green-500 has-[:checked]:bg-green-950"
            >
              <input
                type="radio"
                name="forma"
                value={f.valor}
                checked={forma === f.valor}
                onChange={() => setForma(f.valor)}
                className="sr-only"
              />
              {f.rotulo}
            </label>
          ))}
        </div>
      </fieldset>

      {contratar.isError && (
        <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">
          {mensagemDeErro(contratar.error, 'Não foi possível contratar. Tente de novo.')}
        </p>
      )}

      <button
        type="submit"
        disabled={!planoId || contratar.isPending}
        className="rounded-lg bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-500 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-500"
      >
        {contratar.isPending ? 'Contratando...' : 'Contratar'}
      </button>
    </form>
  );
}

/** O plano contratado e a lista de mensalidades */
function PainelAssinatura({ assinatura }: { assinatura: NonNullable<MinhaAssinatura> }) {
  const situacao = SITUACAO[assinatura.status];
  let numero = 0; // conta só as mensalidades (a taxa de matrícula não entra na conta)

  return (
    <div className="grid gap-5">
      <div className="grid gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{assinatura.plano.nome}</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${situacao.cor}`}>
            {situacao.texto}
          </span>
        </div>
        <p className="text-sm text-zinc-400">
          {assinatura.unidade.nome} · de {formatarDataDoBanco(assinatura.inicio)} até{' '}
          {formatarDataDoBanco(assinatura.fim)}
        </p>
      </div>

      <h2 className="text-lg font-semibold">Mensalidades</h2>
      <ul className="grid gap-3">
        {assinatura.mensalidades.map((mensalidade) => {
          const titulo = mensalidade.taxaMatricula
            ? 'Taxa de matrícula'
            : `Mensalidade ${++numero} de ${assinatura.plano.duracaoMeses}`;
          return (
            <ItemMensalidade
              key={mensalidade.id}
              titulo={titulo}
              mensalidade={mensalidade}
              assinatura={assinatura}
            />
          );
        })}
      </ul>
    </div>
  );
}

/** Uma mensalidade: o valor de hoje (com a SUA calculadora) e o botão de pagar */
function ItemMensalidade({
  titulo,
  mensalidade,
  assinatura,
}: {
  titulo: string;
  mensalidade: Mensalidade;
  assinatura: NonNullable<MinhaAssinatura>;
}) {
  const queryClient = useQueryClient();

  const pagar = useMutation({
    mutationFn: () =>
      api<Mensalidade>(`/mensalidades/${mensalidade.id}/pagamento`, { metodo: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assinatura'] }),
  });

  // A MESMA calculadora que o servidor usa (tarefa 12), rodando aqui no celular
  const valorHoje = calcularMensalidade({
    valorOriginalCentavos: mensalidade.valorOriginalCentavos,
    duracaoMeses: mensalidade.taxaMatricula ? 1 : (assinatura.plano.duracaoMeses as 1 | 6 | 12),
    formaPagamento: assinatura.formaPagamento,
    vencimento: diaDoBanco(mensalidade.vencimento),
    dataPagamento: hojeEmBrasilia(),
  });

  const idTitulo = `mensalidade-${mensalidade.id}`;

  return (
    <li
      aria-labelledby={idTitulo}
      className="grid gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id={idTitulo} className="font-semibold">
          {titulo}
        </h3>
        <span className="text-sm text-zinc-400">
          vence {formatarDataDoBanco(mensalidade.vencimento)}
        </span>
      </div>

      {mensalidade.status === 'PAGA' ? (
        <p className="text-sm text-green-400">
          ✅ Paga em {formatarDataDoBanco(mensalidade.pagoEm ?? mensalidade.vencimento)} ·{' '}
          {formatarReais(mensalidade.valorPagoCentavos ?? 0)}
        </p>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">
            Valor hoje: <strong>{formatarReais(valorHoje.totalCentavos)}</strong>
            {valorHoje.diasAtraso > 0 && (
              <span className="text-red-400"> ({valorHoje.diasAtraso} dias de atraso)</span>
            )}
          </p>
          {!pagar.isSuccess && (
            <button
              type="button"
              onClick={() => pagar.mutate()}
              disabled={pagar.isPending}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-500"
            >
              {pagar.isPending ? 'Pagando...' : 'Pagar'}
            </button>
          )}
        </div>
      )}

      {pagar.isSuccess && (
        <p role="status" className="rounded-lg bg-green-950 px-3 py-2 text-sm text-green-300">
          Pagamento confirmado: {formatarReais(pagar.data.valorPagoCentavos ?? 0)}
        </p>
      )}

      {pagar.isError && (
        <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">
          {mensagemDeErro(pagar.error, 'Não foi possível pagar. Tente de novo.')}
        </p>
      )}
    </li>
  );
}
