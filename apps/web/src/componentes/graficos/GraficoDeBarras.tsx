export interface Barra {
  rotulo: string;
  valor: number;
  /** Texto extra ao lado do valor, ex.: "3 na fila" */
  detalhe?: string;
}

interface Props {
  barras: Barra[];
  /** Como mostrar o número, ex.: (v) => `${Math.round(v * 100)}%` */
  formatar?: (valor: number) => string;
  /** Valor que enche a barra inteira (padrão: o maior da lista) */
  maximo?: number;
  titulo: string;
}

/**
 * 📊 BARRAS HORIZONTAIS: cabem bem no celular (o rótulo fica em cima da barra).
 * É uma lista: o leitor de tela lê "Spinning: 86%".
 */
export function GraficoDeBarras({ barras, formatar = String, maximo, titulo }: Props) {
  const topo = maximo ?? Math.max(1, ...barras.map((b) => b.valor));

  return (
    <figure className="grid gap-2">
      <figcaption className="text-sm text-zinc-400">{titulo}</figcaption>
      {barras.length === 0 ? (
        <p className="text-sm text-zinc-500">Sem dados no período.</p>
      ) : (
        <ul className="grid gap-2">
          {barras.map((b) => (
            <li key={b.rotulo} className="grid gap-1">
              <div className="flex justify-between gap-2 text-sm">
                <span>{b.rotulo}</span>
                <span className="font-semibold tabular-nums">
                  {formatar(b.valor)}
                  {b.detalhe && <span className="ml-2 font-normal text-zinc-400">{b.detalhe}</span>}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-zinc-800" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-green-500"
                  style={{ width: `${Math.min(100, (b.valor / topo) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
