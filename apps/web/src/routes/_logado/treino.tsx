import type { ExecucaoEntrada, Ficha, ItemFicha } from '@pulsefit/contracts';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { useMinhasFichas } from '../../offline/fichas';
import { registrarTreino } from '../../offline/sincronizacao';

export const Route = createFileRoute('/_logado/treino')({
  component: TelaTreino,
});

/** O que o aluno preencheu numa série (texto, porque vem direto do campo da tela) */
interface SerieNaTela {
  repeticoes: string;
  cargaKg: string;
  feita: boolean;
}

/** Cada série tem uma "chave": id do exercício + número da série. Ex.: "abc#2" */
const chave = (itemId: string, numero: number) => `${itemId}#${numero}`;

/** "2026-12-31" → "31/12/2026" */
const dataBr = (data: string) => data.split('-').reverse().join('/');

function TelaTreino() {
  const { usuario } = useAuth();
  const fichas = useMinhasFichas(usuario!.id);
  const [escolhida, setEscolhida] = useState<string | null>(null);

  // Sem escolha ainda: a primeira ficha
  const ficha = fichas.data?.fichas.find((f) => f.id === escolhida) ?? fichas.data?.fichas[0];

  return (
    <section className="grid gap-5 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">Treino de hoje</h1>
        <Link to="/evolucao" className="text-sm text-green-400 underline">
          📈 Minha evolução
        </Link>
      </div>
      {fichas.isPending && (
        <p role="status" className="text-zinc-400">
          Carregando sua ficha...
        </p>
      )}

      {fichas.isError && (
        <div role="alert" className="grid gap-3 rounded-xl bg-red-950 p-4 text-red-200">
          <p>Não foi possível carregar sua ficha de treino.</p>
          <button
            type="button"
            onClick={() => void fichas.refetch()}
            className="justify-self-start rounded-lg bg-red-800 px-3 py-1 text-sm font-semibold text-white"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {fichas.isSuccess && fichas.data.fichas.length === 0 && (
        <p className="text-zinc-400">
          Você ainda não tem uma ficha de treino. Fale com um instrutor na academia. 💪
        </p>
      )}

      {fichas.data?.doAparelho && (
        <p className="rounded-lg border border-amber-700 bg-amber-950 px-3 py-2 text-sm text-amber-200">
          📶 Sem conexão: mostrando a ficha guardada no aparelho. Pode treinar normalmente!
        </p>
      )}

      {/* Mais de uma ficha (Treino A, Treino B...): botões para escolher */}
      {fichas.isSuccess && fichas.data.fichas.length > 1 && (
        <div role="group" aria-label="Escolher ficha" className="flex flex-wrap gap-2">
          {fichas.data.fichas.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === ficha?.id}
              onClick={() => setEscolhida(f.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                f.id === ficha?.id ? 'bg-green-700 text-white' : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {f.nome}
            </button>
          ))}
        </div>
      )}

      {/* key: trocar de ficha começa o formulário do zero */}
      {ficha && <FormularioDoTreino key={ficha.versao.id} ficha={ficha} usuarioId={usuario!.id} />}
    </section>
  );
}

function FormularioDoTreino({ ficha, usuarioId }: { ficha: Ficha; usuarioId: string }) {
  // Começa com o que o instrutor passou (repetições e carga da ficha), nenhuma série feita
  const inicial = () => {
    const series: Record<string, SerieNaTela> = {};
    for (const item of ficha.versao.itens) {
      for (let numero = 1; numero <= item.series; numero++) {
        series[chave(item.id, numero)] = {
          repeticoes: String(item.repeticoes),
          cargaKg: String(item.cargaKg ?? 0),
          feita: false,
        };
      }
    }
    return series;
  };
  const [series, setSeries] = useState(inicial);
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const mudar = (k: string, mudanca: Partial<SerieNaTela>) =>
    setSeries((atual) => ({ ...atual, [k]: { ...atual[k]!, ...mudanca } }));

  const feitas = Object.values(series).filter((s) => s.feita).length;

  async function concluir() {
    setSalvando(true);
    const execucao: ExecucaoEntrada = {
      clientId: crypto.randomUUID(), // o "RG" do treino, criado aqui no celular
      versaoId: ficha.versao.id, // a versão que o aluno tinha na mão (mesmo que já exista outra)
      feitoEm: new Date().toISOString(),
      series: ficha.versao.itens.flatMap((item) =>
        Array.from({ length: item.series }, (_, i) => i + 1)
          .filter((numero) => series[chave(item.id, numero)]!.feita)
          .map((numero) => {
            const s = series[chave(item.id, numero)]!;
            return {
              itemId: item.id,
              numero,
              repeticoes: Number(s.repeticoes) || 0,
              cargaKg: Number(s.cargaKg) || 0,
            };
          }),
      ),
    };
    // Guarda no aparelho e envia quando der (agora, se houver internet)
    await registrarTreino(usuarioId, execucao);
    setSeries(inicial());
    setSalvando(false);
    setAviso('✅ Treino registrado! Bom descanso.');
  }

  return (
    <div className="grid gap-4">
      <div>
        <h2 className="text-xl font-semibold">{ficha.nome}</h2>
        <p className="text-sm text-zinc-400">
          Válida até {dataBr(ficha.versao.validaAte)} · {ficha.instrutor.nome}
        </p>
        {ficha.versao.observacoes && (
          <p className="mt-2 text-sm text-zinc-300">📝 {ficha.versao.observacoes}</p>
        )}
      </div>

      {aviso && (
        <p role="status" className="rounded-lg bg-green-950 px-3 py-2 text-sm text-green-200">
          {aviso}
        </p>
      )}

      <ol className="grid gap-3">
        {ficha.versao.itens.map((item) => (
          <CartaoExercicio key={item.id} item={item} series={series} aoMudar={mudar} />
        ))}
      </ol>

      <button
        type="button"
        disabled={feitas === 0 || salvando}
        onClick={() => void concluir()}
        className="rounded-xl bg-green-700 py-3 text-lg font-bold text-white disabled:bg-zinc-800 disabled:text-zinc-500"
      >
        {salvando ? 'Salvando...' : `Concluir treino (${feitas} séries)`}
      </button>
    </div>
  );
}

function CartaoExercicio({
  item,
  series,
  aoMudar,
}: {
  item: ItemFicha;
  series: Record<string, SerieNaTela>;
  aoMudar: (chave: string, mudanca: Partial<SerieNaTela>) => void;
}) {
  const nome = item.exercicio.nome;
  return (
    <li className="grid gap-3 rounded-xl bg-zinc-900 p-4">
      <div>
        <h3 className="font-semibold">
          {item.ordem}. {nome}
        </h3>
        <p className="text-sm text-zinc-400">
          {item.series} × {item.repeticoes}
          {item.cargaKg !== null && ` · ${item.cargaKg} kg`} · descanso {item.descansoSegundos} s
        </p>
        {item.observacoes && <p className="text-sm text-zinc-300">📝 {item.observacoes}</p>}
      </div>

      {Array.from({ length: item.series }, (_, i) => i + 1).map((numero) => {
        const k = chave(item.id, numero);
        const s = series[k]!;
        return (
          <div key={k} className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={s.feita}
                onChange={(e) => aoMudar(k, { feita: e.target.checked })}
                aria-label={`Série ${numero} de ${nome} feita`}
                className="size-5 accent-green-600"
              />
              <span aria-hidden="true">Série {numero}</span>
            </label>
            <label className="flex items-center gap-1">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={s.repeticoes}
                onChange={(e) => aoMudar(k, { repeticoes: e.target.value })}
                aria-label={`Repetições da série ${numero} de ${nome}`}
                className="w-14 rounded-md bg-zinc-800 px-2 py-1 text-center"
              />
              <span aria-hidden="true">rep</span>
            </label>
            <label className="flex items-center gap-1">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step={0.5}
                value={s.cargaKg}
                onChange={(e) => aoMudar(k, { cargaKg: e.target.value })}
                aria-label={`Carga da série ${numero} de ${nome} (kg)`}
                className="w-16 rounded-md bg-zinc-800 px-2 py-1 text-center"
              />
              <span aria-hidden="true">kg</span>
            </label>
          </div>
        );
      })}
    </li>
  );
}
