import type { UnidadeComDetalhes } from '@pulsefit/contracts';
import { estaAberta, formatarCep, resumirSemana } from '@pulsefit/domain';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { api } from '../../api/cliente';

export const Route = createFileRoute('/_logado/unidades')({
  component: TelaUnidades,
});

function TelaUnidades() {
  const unidades = useQuery({
    queryKey: ['unidades'],
    queryFn: () => api<UnidadeComDetalhes[]>('/unidades'),
  });

  return (
    <section className="grid gap-5 p-4">
      <h1 className="text-2xl font-bold">Nossas unidades</h1>

      {unidades.isPending && <p className="text-zinc-400">Carregando...</p>}
      {unidades.isError && (
        <div role="alert" className="grid gap-3 rounded-xl bg-red-950 p-4 text-red-200">
          <p>Não foi possível carregar as unidades.</p>
          <button
            type="button"
            onClick={() => void unidades.refetch()}
            className="justify-self-start rounded-lg bg-red-800 px-3 py-1 text-sm font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      )}

      <ul className="grid gap-4">
        {unidades.data?.map((u) => (
          <CartaoUnidade key={u.id} unidade={u} />
        ))}
      </ul>
    </section>
  );
}

function CartaoUnidade({ unidade }: { unidade: UnidadeComDetalhes }) {
  const aberta = estaAberta(unidade.horarios);
  const { endereco } = unidade;

  return (
    <li className="grid gap-3 rounded-xl bg-zinc-900 p-4" aria-label={unidade.nome}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{unidade.nome}</h2>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
            aberta ? 'bg-green-900 text-green-200' : 'bg-zinc-800 text-zinc-300'
          }`}
        >
          {aberta ? '● Aberta agora' : 'Fechada agora'}
        </span>
      </div>

      {/* address: o jeito certo de marcar um endereço em HTML */}
      <address className="text-sm not-italic text-zinc-300">
        {endereco ? (
          <>
            {endereco.logradouro}, {endereco.numero}
            {endereco.complemento && ` · ${endereco.complemento}`}
            <br />
            {endereco.bairro} · {unidade.cidade}/{unidade.estado} · CEP {formatarCep(endereco.cep)}
          </>
        ) : (
          <>
            {unidade.cidade}/{unidade.estado}{' '}
            <span className="text-zinc-500">(endereço em breve)</span>
          </>
        )}
      </address>

      <div>
        <h3 className="text-sm font-semibold text-zinc-400">Horário de funcionamento</h3>
        <ul className="mt-1 text-sm">
          {resumirSemana(unidade.horarios).map((linha) => (
            <li key={linha}>{linha}</li>
          ))}
        </ul>
      </div>
    </li>
  );
}
