import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { api, ErroApi } from '../../api/cliente';

export const Route = createFileRoute('/_logado/gerenciar')({
  // Só o ADMIN entra aqui. (Esconder a aba não basta: alguém poderia digitar o endereço.
  // E mesmo assim, quem protege de verdade é a API, com as placas @Perfis.)
  beforeLoad: ({ context }) => {
    if (context.auth.usuario?.perfil !== 'ADMIN') throw redirect({ to: '/aulas' });
  },
  component: TelaGerenciar,
});

// O que a tela usa de cada cadastro
interface Modalidade {
  id: string;
  nome: string;
}
interface Instrutor {
  id: string;
  nome: string;
  modalidades: { id: string }[];
}
interface Sala {
  id: string;
  nome: string;
  unidadeId: string;
}
interface Unidade {
  id: string;
  nome: string;
}

const DIAS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const estiloCampo =
  'rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus-visible:outline-2 focus-visible:outline-green-500 disabled:opacity-50';

function TelaGerenciar() {
  const queryClient = useQueryClient();

  // Os cadastros que preenchem as caixinhas de escolha
  const modalidades = useQuery({
    queryKey: ['modalidades'],
    queryFn: () => api<Modalidade[]>('/modalidades'),
  });
  const instrutores = useQuery({
    queryKey: ['instrutores'],
    queryFn: () => api<Instrutor[]>('/instrutores'),
  });
  const salas = useQuery({ queryKey: ['salas'], queryFn: () => api<Sala[]>('/salas') });
  const unidades = useQuery({
    queryKey: ['unidades'],
    queryFn: () => api<Unidade[]>('/unidades'),
  });

  // O formulário
  const [modalidadeId, setModalidadeId] = useState('');
  const [instrutorId, setInstrutorId] = useState('');
  const [salaId, setSalaId] = useState('');
  const [data, setData] = useState('');
  const [hora, setHora] = useState('19:00');
  const [duracao, setDuracao] = useState('50');
  const [vagas, setVagas] = useState('20');
  const [repetir, setRepetir] = useState(false);
  const [dias, setDias] = useState<number[]>([]);
  const [ate, setAte] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  // Só aparecem os instrutores que dão a modalidade escolhida
  const instrutoresDaModalidade = (instrutores.data ?? []).filter((instrutor) =>
    instrutor.modalidades.some((m) => m.id === modalidadeId),
  );

  const nomeDaUnidade = (id: string) => unidades.data?.find((u) => u.id === id)?.nome ?? '';

  function alternarDia(dia: number) {
    setDias((atuais) =>
      atuais.includes(dia) ? atuais.filter((d) => d !== dia) : [...atuais, dia].sort(),
    );
  }

  const criar = useMutation({
    mutationFn: async () => {
      const base = {
        modalidadeId,
        instrutorId,
        salaId,
        duracaoMin: Number(duracao),
        vagas: Number(vagas),
      };
      if (repetir) {
        const serie = await api<{ quantidade: number }>('/aulas/serie', {
          metodo: 'POST',
          corpo: { ...base, diasDaSemana: dias, hora, de: data, ate },
        });
        return `Série criada: ${serie.quantidade} aulas.`;
      }
      await api('/aulas', {
        metodo: 'POST',
        corpo: { ...base, inicio: `${data}T${hora}:00-03:00` },
      });
      return 'Aula criada!';
    },
    onSuccess: (mensagem) => {
      setAviso(mensagem);
      void queryClient.invalidateQueries({ queryKey: ['aulas'] });
    },
    onMutate: () => setAviso(null),
  });

  const carregando =
    modalidades.isPending || instrutores.isPending || salas.isPending || unidades.isPending;
  const deuErro = modalidades.isError || instrutores.isError || salas.isError || unidades.isError;

  return (
    <section className="grid gap-6 p-4">
      <h1 className="text-2xl font-bold">Gerenciar aulas</h1>

      {carregando && (
        <p className="text-zinc-400" role="status">
          Carregando cadastros...
        </p>
      )}
      {deuErro && (
        <p role="alert" className="rounded-xl bg-red-950 p-4 text-red-200">
          Não foi possível carregar os cadastros.
        </p>
      )}

      {!carregando && !deuErro && (
        <form
          onSubmit={(evento) => {
            evento.preventDefault();
            criar.mutate();
          }}
          className="grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
        >
          <h2 className="text-lg font-semibold">Nova aula</h2>

          <label className="grid gap-1 text-sm text-zinc-300">
            Modalidade
            <select
              required
              value={modalidadeId}
              onChange={(e) => {
                setModalidadeId(e.target.value);
                setInstrutorId(''); // o instrutor depende da modalidade
              }}
              className={estiloCampo}
            >
              <option value="">Escolha...</option>
              {modalidades.data?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-sm text-zinc-300">
            Instrutor
            <select
              required
              disabled={!modalidadeId}
              value={instrutorId}
              onChange={(e) => setInstrutorId(e.target.value)}
              className={estiloCampo}
            >
              <option value="">Escolha...</option>
              {instrutoresDaModalidade.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-sm text-zinc-300">
            Sala
            <select
              required
              value={salaId}
              onChange={(e) => setSalaId(e.target.value)}
              className={estiloCampo}
            >
              <option value="">Escolha...</option>
              {salas.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome} — {nomeDaUnidade(s.unidadeId)}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-sm text-zinc-300">
              Data
              <input
                type="date"
                required
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={estiloCampo}
              />
            </label>
            <label className="grid gap-1 text-sm text-zinc-300">
              Hora
              <input
                type="time"
                required
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className={estiloCampo}
              />
            </label>
            <label className="grid gap-1 text-sm text-zinc-300">
              Duração (min)
              <input
                type="number"
                min={15}
                max={240}
                required
                value={duracao}
                onChange={(e) => setDuracao(e.target.value)}
                className={estiloCampo}
              />
            </label>
            <label className="grid gap-1 text-sm text-zinc-300">
              Vagas
              <input
                type="number"
                min={1}
                required
                value={vagas}
                onChange={(e) => setVagas(e.target.value)}
                className={estiloCampo}
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={repetir}
              onChange={(e) => setRepetir(e.target.checked)}
              className="size-4 accent-green-500"
            />
            Repetir toda semana
          </label>

          {repetir && (
            <div className="grid gap-3 rounded-xl border border-zinc-800 p-3">
              <fieldset>
                <legend className="mb-2 text-sm text-zinc-300">Dias da semana</legend>
                <div className="flex flex-wrap gap-2">
                  {DIAS_DA_SEMANA.map((nome, dia) => (
                    <label
                      key={nome}
                      className="cursor-pointer rounded-lg border border-zinc-700 px-3 py-1.5 text-sm has-[:checked]:border-green-500 has-[:checked]:bg-green-950"
                    >
                      <input
                        type="checkbox"
                        checked={dias.includes(dia)}
                        onChange={() => alternarDia(dia)}
                        className="sr-only"
                      />
                      {nome}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="grid gap-1 text-sm text-zinc-300">
                Repetir até
                <input
                  type="date"
                  required
                  value={ate}
                  onChange={(e) => setAte(e.target.value)}
                  className={estiloCampo}
                />
              </label>
            </div>
          )}

          {aviso && (
            <p role="status" className="rounded-lg bg-green-950 px-3 py-2 text-sm text-green-300">
              {aviso}
            </p>
          )}
          {criar.isError && (
            <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">
              {criar.error instanceof ErroApi
                ? criar.error.message
                : 'Não foi possível criar. Tente de novo.'}
            </p>
          )}

          <button
            type="submit"
            disabled={criar.isPending || (repetir && dias.length === 0)}
            className="rounded-lg bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-500 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-500"
          >
            {criar.isPending ? 'Criando...' : repetir ? 'Criar série' : 'Criar aula'}
          </button>
        </form>
      )}
    </section>
  );
}
