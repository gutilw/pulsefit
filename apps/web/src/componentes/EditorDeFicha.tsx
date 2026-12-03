import {
  novaVersaoFichaSchema,
  type Exercicio,
  type Ficha,
  type ItemFichaEntrada,
} from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { useState, type FormEvent } from 'react';

/** O que o editor entrega ao salvar (a tela decide se cria a ficha ou uma versão nova) */
export interface FichaPreenchida {
  nome: string;
  validaAte: string;
  observacoes: string | null;
  itens: ItemFichaEntrada[];
}

/** Uma linha de exercício no formulário (tudo texto, como vem dos campos) */
interface Linha {
  /** Só para o React saber qual linha é qual ao remover */
  chave: number;
  exercicioId: string;
  series: string;
  repeticoes: string;
  cargaKg: string;
  descansoSegundos: string;
  observacoes: string;
}

let proximaChave = 1;
const linhaVazia = (): Linha => ({
  chave: proximaChave++,
  exercicioId: '',
  series: '3',
  repeticoes: '10',
  cargaKg: '',
  descansoSegundos: '60',
  observacoes: '',
});

/** Validade padrão: 30 dias a partir de hoje (e nunca no passado) */
function validadeInicial(ficha?: Ficha) {
  const daqui30 = somarDias(hojeEmBrasilia(), 30);
  if (!ficha || ficha.versao.validaAte < hojeEmBrasilia()) return daqui30;
  return ficha.versao.validaAte;
}

interface Props {
  exercicios: Exercicio[];
  /** Ficha que está sendo editada (sem ela, é uma ficha nova) */
  ficha?: Ficha;
  salvando: boolean;
  /** Erro vindo da API (ex.: validade no passado) */
  erroDaApi: string | null;
  aoSalvar: (dados: FichaPreenchida) => void;
  aoCancelar: () => void;
}

/**
 * ✏️ Formulário para montar a ficha: nome, validade, observações e os exercícios.
 * Editando, começa com o que está na versão atual — e salvar cria a VERSÃO SEGUINTE.
 */
export function EditorDeFicha({
  exercicios,
  ficha,
  salvando,
  erroDaApi,
  aoSalvar,
  aoCancelar,
}: Props) {
  const [nome, setNome] = useState(ficha?.nome ?? '');
  const [validaAte, setValidaAte] = useState(() => validadeInicial(ficha));
  const [observacoes, setObservacoes] = useState(ficha?.versao.observacoes ?? '');
  const [linhas, setLinhas] = useState<Linha[]>(() =>
    ficha
      ? ficha.versao.itens.map((item) => ({
          chave: proximaChave++,
          exercicioId: item.exercicio.id,
          series: String(item.series),
          repeticoes: String(item.repeticoes),
          cargaKg: item.cargaKg === null ? '' : String(item.cargaKg),
          descansoSegundos: String(item.descansoSegundos),
          observacoes: item.observacoes ?? '',
        }))
      : [linhaVazia()],
  );
  const [erro, setErro] = useState<string | null>(null);

  const mudarLinha = (chave: number, mudanca: Partial<Linha>) =>
    setLinhas((atuais) => atuais.map((l) => (l.chave === chave ? { ...l, ...mudanca } : l)));

  function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!ficha && nome.trim().length < 2) {
      setErro('Dê um nome para a ficha (ex.: Treino A)');
      return;
    }
    // Monta o que a API espera e confere com o MESMO contrato que a API usa
    const resultado = novaVersaoFichaSchema.safeParse({
      validaAte,
      observacoes: observacoes.trim() || null,
      itens: linhas.map((l) => ({
        exercicioId: l.exercicioId,
        series: Number(l.series),
        repeticoes: Number(l.repeticoes),
        cargaKg: l.cargaKg.trim() === '' ? null : Number(l.cargaKg),
        descansoSegundos: Number(l.descansoSegundos),
        observacoes: l.observacoes.trim() || null,
      })),
    });
    if (!resultado.success) {
      const problema = resultado.error.issues[0]!;
      const linha = problema.path[0] === 'itens' ? Number(problema.path[1]) + 1 : null;
      setErro(linha ? `Exercício ${linha}: ${problema.message}` : problema.message);
      return;
    }
    setErro(null);
    aoSalvar({ nome: nome.trim(), ...resultado.data });
  }

  const campo = 'rounded-md bg-zinc-800 px-2 py-1.5 text-zinc-100';

  return (
    <form onSubmit={salvar} className="grid gap-4" noValidate>
      <h2 className="text-xl font-semibold">
        {ficha
          ? `Editar ${ficha.nome} (vai virar a versão ${ficha.versao.numero + 1})`
          : 'Nova ficha'}
      </h2>

      {!ficha && (
        <label className="grid gap-1 text-sm">
          Nome da ficha
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Treino A — Peito e tríceps"
            className={campo}
          />
        </label>
      )}

      <label className="grid gap-1 text-sm">
        Válida até
        <input
          type="date"
          value={validaAte}
          onChange={(e) => setValidaAte(e.target.value)}
          className={campo}
        />
      </label>

      <label className="grid gap-1 text-sm">
        Observações
        <textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          className={campo}
        />
      </label>

      <ol className="grid gap-3">
        {linhas.map((l, i) => {
          const n = i + 1;
          return (
            <li key={l.chave} className="grid gap-2 rounded-xl bg-zinc-900 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Exercício {n}</span>
                <button
                  type="button"
                  onClick={() => setLinhas((atuais) => atuais.filter((x) => x.chave !== l.chave))}
                  disabled={linhas.length === 1}
                  aria-label={`Remover exercício ${n}`}
                  className="rounded-md px-2 py-1 text-red-300 hover:bg-red-950 disabled:opacity-40"
                >
                  Remover
                </button>
              </div>
              <select
                value={l.exercicioId}
                onChange={(e) => mudarLinha(l.chave, { exercicioId: e.target.value })}
                aria-label={`Exercício ${n}`}
                className={campo}
              >
                <option value="">Escolha o exercício...</option>
                {exercicios.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome} ({e.grupoMuscular})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-4 gap-2">
                <label className="grid gap-1">
                  Séries
                  <input
                    type="number"
                    min={1}
                    value={l.series}
                    onChange={(e) => mudarLinha(l.chave, { series: e.target.value })}
                    aria-label={`Séries do exercício ${n}`}
                    className={campo}
                  />
                </label>
                <label className="grid gap-1">
                  Repetições
                  <input
                    type="number"
                    min={1}
                    value={l.repeticoes}
                    onChange={(e) => mudarLinha(l.chave, { repeticoes: e.target.value })}
                    aria-label={`Repetições do exercício ${n}`}
                    className={campo}
                  />
                </label>
                <label className="grid gap-1">
                  Carga (kg)
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={l.cargaKg}
                    onChange={(e) => mudarLinha(l.chave, { cargaKg: e.target.value })}
                    aria-label={`Carga do exercício ${n} (kg)`}
                    className={campo}
                  />
                </label>
                <label className="grid gap-1">
                  Descanso (s)
                  <input
                    type="number"
                    min={0}
                    value={l.descansoSegundos}
                    onChange={(e) => mudarLinha(l.chave, { descansoSegundos: e.target.value })}
                    aria-label={`Descanso do exercício ${n} (segundos)`}
                    className={campo}
                  />
                </label>
              </div>
              <input
                value={l.observacoes}
                onChange={(e) => mudarLinha(l.chave, { observacoes: e.target.value })}
                placeholder="Observação (opcional)"
                aria-label={`Observação do exercício ${n}`}
                className={campo}
              />
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={() => setLinhas((atuais) => [...atuais, linhaVazia()])}
        className="justify-self-start rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-semibold"
      >
        + Adicionar exercício
      </button>

      {(erro ?? erroDaApi) && (
        <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-200">
          {erro ?? erroDaApi}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={salvando}
          className="rounded-lg bg-green-700 px-4 py-2 font-semibold text-white disabled:opacity-50"
        >
          {salvando ? 'Salvando...' : ficha ? 'Salvar nova versão' : 'Criar ficha'}
        </button>
        <button
          type="button"
          onClick={aoCancelar}
          className="rounded-lg px-4 py-2 text-zinc-300 hover:bg-zinc-800"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
