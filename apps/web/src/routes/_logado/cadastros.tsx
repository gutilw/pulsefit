import type { Plano, Unidade, Valor } from '@pulsefit/contracts';
import { formatarReais, hojeEmBrasilia, reaisParaCentavos } from '@pulsefit/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState, type FormEvent, type ReactNode } from 'react';
import { api, ErroApi } from '../../api/cliente';
import { formatarDataDoBanco } from '../../utils/formatar';

export const Route = createFileRoute('/_logado/cadastros')({
  // Só o ADMIN cadastra unidades, planos e valores (a API também confere)
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'ADMIN') throw redirect({ to: '/aulas' });
  },
  component: TelaCadastros,
});

const campo = 'rounded-md bg-zinc-800 px-3 py-2 text-base text-zinc-100';
const botao =
  'justify-self-start rounded-lg bg-green-700 px-4 py-2 font-semibold text-white hover:bg-green-800 disabled:opacity-50';

/** A mensagem de erro de um envio (da API ou de conexão) */
const mensagemDeErro = (erro: unknown) =>
  erro instanceof ErroApi
    ? (Object.values(erro.erros).flat()[0] ?? erro.message)
    : 'Não foi possível salvar. Confira a internet e tente de novo.';

/** Moldura de cada cadastro: título, o formulário, e os avisos de sucesso ou erro */
function Secao(props: {
  titulo: string;
  aviso: string | null;
  erro: string | null;
  children: ReactNode;
}) {
  return (
    <section aria-label={props.titulo} className="grid gap-3 rounded-xl bg-zinc-900 p-4">
      <h2 className="text-lg font-semibold">{props.titulo}</h2>
      {props.children}
      {props.aviso && (
        <p role="status" className="text-sm text-green-300">
          {props.aviso}
        </p>
      )}
      {props.erro && (
        <p role="alert" className="text-sm text-red-300">
          {props.erro}
        </p>
      )}
    </section>
  );
}

function TelaCadastros() {
  return (
    <div className="grid gap-5 p-4">
      <h1 className="text-2xl font-bold">Cadastros</h1>
      <NovaUnidade />
      <NovoPlano />
      <TaxaDeMatricula />
    </div>
  );
}

// ───────────────────────── Unidade ─────────────────────────

function NovaUnidade() {
  const queryClient = useQueryClient();
  const [dados, setDados] = useState({ nome: '', cidade: '', estado: '', capacidade: '' });
  const [aviso, setAviso] = useState<string | null>(null);

  const salvar = useMutation({
    mutationFn: () =>
      api<Unidade>('/unidades', {
        metodo: 'POST',
        corpo: {
          nome: dados.nome,
          cidade: dados.cidade,
          estado: dados.estado,
          capacidadeMaxima: Number(dados.capacidade),
        },
      }),
    onSuccess: async (unidade) => {
      setAviso(`✅ Unidade ${unidade.nome} cadastrada. Endereço e horário: aba Unidades.`);
      setDados({ nome: '', cidade: '', estado: '', capacidade: '' });
      await queryClient.invalidateQueries({ queryKey: ['unidades'] });
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    salvar.mutate();
  }

  return (
    <Secao
      titulo="Nova unidade"
      aviso={aviso}
      erro={salvar.isError ? mensagemDeErro(salvar.error) : null}
    >
      <form onSubmit={enviar} className="grid gap-3 text-sm">
        <label className="grid gap-1">
          Nome da unidade
          <input
            value={dados.nome}
            onChange={(e) => setDados({ ...dados, nome: e.target.value })}
            className={campo}
          />
        </label>
        <div className="grid grid-cols-[1fr_5rem] gap-3">
          <label className="grid gap-1">
            Cidade
            <input
              value={dados.cidade}
              onChange={(e) => setDados({ ...dados, cidade: e.target.value })}
              className={campo}
            />
          </label>
          <label className="grid gap-1">
            UF
            <input
              value={dados.estado}
              maxLength={2}
              onChange={(e) => setDados({ ...dados, estado: e.target.value.toUpperCase() })}
              className={campo}
            />
          </label>
        </div>
        <label className="grid gap-1">
          Lotação máxima (pessoas ao mesmo tempo)
          <input
            type="number"
            min={1}
            value={dados.capacidade}
            onChange={(e) => setDados({ ...dados, capacidade: e.target.value })}
            className={campo}
          />
        </label>
        <button type="submit" disabled={salvar.isPending} className={botao}>
          {salvar.isPending ? 'Salvando...' : 'Cadastrar unidade'}
        </button>
      </form>
    </Secao>
  );
}

// ───────────────────────── Plano ─────────────────────────

const PLANO_VAZIO = {
  nome: '',
  descricao: '',
  valor: '',
  duracaoMeses: '1',
  limite: '',
  todasUnidades: false,
};

function NovoPlano() {
  const queryClient = useQueryClient();
  const [dados, setDados] = useState(PLANO_VAZIO);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  const salvar = useMutation({
    mutationFn: (valorMensalCentavos: number) =>
      api<Plano>('/planos', {
        metodo: 'POST',
        corpo: {
          nome: dados.nome,
          descricao: dados.descricao.trim() || null,
          valorMensalCentavos,
          duracaoMeses: Number(dados.duracaoMeses),
          limiteAulasSemana: dados.limite ? Number(dados.limite) : null, // vazio = ilimitado
          acessoTodasUnidades: dados.todasUnidades,
        },
      }),
    onSuccess: async (plano) => {
      setAviso(
        `✅ Plano ${plano.nome} cadastrado (${formatarReais(plano.valorMensalCentavos)}/mês).`,
      );
      setDados(PLANO_VAZIO);
      await queryClient.invalidateQueries({ queryKey: ['planos'] });
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    const centavos = reaisParaCentavos(dados.valor);
    if (centavos === null) {
      setErroLocal('Valor mensal inválido. Use, por exemplo, 149,90');
      return;
    }
    setErroLocal(null);
    salvar.mutate(centavos);
  }

  return (
    <Secao
      titulo="Novo plano"
      aviso={aviso}
      erro={erroLocal ?? (salvar.isError ? mensagemDeErro(salvar.error) : null)}
    >
      <form onSubmit={enviar} className="grid gap-3 text-sm">
        <label className="grid gap-1">
          Nome do plano
          <input
            value={dados.nome}
            onChange={(e) => setDados({ ...dados, nome: e.target.value })}
            className={campo}
          />
        </label>
        <label className="grid gap-1">
          Descrição
          <textarea
            value={dados.descricao}
            rows={2}
            onChange={(e) => setDados({ ...dados, descricao: e.target.value })}
            className={campo}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1">
            Valor mensal (R$)
            <input
              inputMode="decimal"
              placeholder="149,90"
              value={dados.valor}
              onChange={(e) => setDados({ ...dados, valor: e.target.value })}
              className={campo}
            />
          </label>
          <label className="grid gap-1">
            Duração
            <select
              value={dados.duracaoMeses}
              onChange={(e) => setDados({ ...dados, duracaoMeses: e.target.value })}
              className={campo}
            >
              <option value="1">1 mês</option>
              <option value="6">6 meses (8% de desconto)</option>
              <option value="12">12 meses (15% de desconto)</option>
            </select>
          </label>
        </div>
        <label className="grid gap-1">
          Aulas por semana (vazio = ilimitado)
          <input
            type="number"
            min={1}
            value={dados.limite}
            onChange={(e) => setDados({ ...dados, limite: e.target.value })}
            className={campo}
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={dados.todasUnidades}
            onChange={(e) => setDados({ ...dados, todasUnidades: e.target.checked })}
            className="size-4 accent-green-600"
          />
          Dá acesso a todas as unidades
        </label>
        <button type="submit" disabled={salvar.isPending} className={botao}>
          {salvar.isPending ? 'Salvando...' : 'Cadastrar plano'}
        </button>
      </form>
    </Secao>
  );
}

// ───────────────────────── Taxa de matrícula ─────────────────────────

function TaxaDeMatricula() {
  const queryClient = useQueryClient();
  const historico = useQuery({
    queryKey: ['financeiro', 'valores'],
    queryFn: () => api<Valor[]>('/financeiro/valores'),
  });
  const [valor, setValor] = useState('');
  const [desde, setDesde] = useState(hojeEmBrasilia());
  const [aviso, setAviso] = useState<string | null>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  const reajustar = useMutation({
    mutationFn: (valorCentavos: number) =>
      api<Valor>('/financeiro/valores', {
        metodo: 'POST',
        corpo: { chave: 'TAXA_MATRICULA', valorCentavos, vigenteDesde: desde },
      }),
    onSuccess: async (novo) => {
      setAviso(
        `✅ Taxa de ${formatarReais(novo.valorCentavos)} a partir de ${formatarDataDoBanco(novo.vigenteDesde)}.`,
      );
      setValor('');
      await queryClient.invalidateQueries({ queryKey: ['financeiro', 'valores'] });
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    const centavos = reaisParaCentavos(valor);
    if (centavos === null) {
      setErroLocal('Valor inválido. Use, por exemplo, 99,90');
      return;
    }
    setErroLocal(null);
    reajustar.mutate(centavos);
  }

  return (
    <Secao
      titulo="Taxa de matrícula"
      aviso={aviso}
      erro={erroLocal ?? (reajustar.isError ? mensagemDeErro(reajustar.error) : null)}
    >
      <p className="text-sm text-zinc-400">
        Um reajuste vale de uma data em diante. Matrículas já feitas continuam com o valor da época.
      </p>

      {historico.isPending && <p className="text-sm text-zinc-400">Carregando...</p>}
      {historico.data && (
        <ul className="grid gap-1 text-sm" aria-label="Histórico da taxa">
          {historico.data.map((v) => (
            <li key={v.id} className="flex justify-between">
              <span>desde {formatarDataDoBanco(v.vigenteDesde)}</span>
              <span className="font-semibold">
                {formatarReais(v.valorCentavos)}
                {v.vigenteAgora && <span className="ml-2 text-green-400">(vale hoje)</span>}
                {v.vigenteDesde > hojeEmBrasilia() && (
                  <span className="ml-2 text-amber-400">(agendado)</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={enviar} className="grid grid-cols-2 gap-3 text-sm">
        <label className="grid gap-1">
          Novo valor (R$)
          <input
            inputMode="decimal"
            placeholder="99,90"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className={campo}
          />
        </label>
        <label className="grid gap-1">
          A partir de
          <input
            type="date"
            min={hojeEmBrasilia()}
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className={campo}
          />
        </label>
        <button type="submit" disabled={reajustar.isPending} className={botao}>
          {reajustar.isPending ? 'Salvando...' : 'Reajustar'}
        </button>
      </form>
    </Secao>
  );
}
