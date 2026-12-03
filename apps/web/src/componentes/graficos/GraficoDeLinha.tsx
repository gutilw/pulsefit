export interface Ponto {
  /** Rótulo do eixo X, ex.: "12/11" */
  rotulo: string;
  valor: number;
  /** Texto extra do ponto, ex.: "8 repetições" */
  detalhe?: string;
}

interface Props {
  pontos: Ponto[];
  unidade: string;
  titulo: string;
}

// Tamanho "de desenho" do SVG (ele estica para caber na tela)
const LARGURA = 320;
const ALTURA = 160;
const MARGEM = { esquerda: 36, direita: 12, topo: 12, baixo: 24 };

/**
 * 📈 GRÁFICO DE LINHA em SVG puro (sem biblioteca: o app continua leve).
 * Para quem usa leitor de tela, o desenho é escondido e uma TABELA com os mesmos
 * números é lida no lugar.
 */
export function GraficoDeLinha({ pontos, unidade, titulo }: Props) {
  if (pontos.length === 0) {
    return <p className="text-sm text-zinc-500">Ainda não há treinos registrados.</p>;
  }

  const valores = pontos.map((p) => p.valor);
  const menor = Math.min(...valores);
  const maior = Math.max(...valores);
  // Uma folga em cima e embaixo, para a linha não encostar nas bordas
  const folga = Math.max(1, (maior - menor) * 0.15);
  const [min, max] = [Math.max(0, menor - folga), maior + folga];

  const largura = LARGURA - MARGEM.esquerda - MARGEM.direita;
  const altura = ALTURA - MARGEM.topo - MARGEM.baixo;
  const x = (i: number) =>
    MARGEM.esquerda + (pontos.length === 1 ? largura / 2 : (i / (pontos.length - 1)) * largura);
  const y = (v: number) => MARGEM.topo + altura - ((v - min) / (max - min)) * altura;
  const caminho = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.valor)}`).join(' ');

  const primeiro = pontos[0]!;
  const ultimo = pontos[pontos.length - 1]!;
  const variacao = ultimo.valor - primeiro.valor;

  return (
    <figure className="grid gap-2">
      <figcaption className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-zinc-400">{titulo}</span>
        <span className={variacao >= 0 ? 'text-green-400' : 'text-amber-400'}>
          {variacao >= 0 ? '▲' : '▼'} {Math.abs(variacao).toLocaleString('pt-BR')} {unidade}
        </span>
      </figcaption>

      <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} className="w-full" aria-hidden="true">
        {/* linhas de referência: menor e maior valor */}
        {[menor, maior].map((v) => (
          <g key={v}>
            <line
              x1={MARGEM.esquerda}
              x2={LARGURA - MARGEM.direita}
              y1={y(v)}
              y2={y(v)}
              stroke="rgb(63 63 70)"
              strokeDasharray="3 3"
            />
            <text
              x={MARGEM.esquerda - 4}
              y={y(v) + 3}
              textAnchor="end"
              fontSize="9"
              fill="rgb(161 161 170)"
            >
              {v.toLocaleString('pt-BR')}
            </text>
          </g>
        ))}
        <path d={caminho} fill="none" stroke="rgb(34 197 94)" strokeWidth="2" />
        {pontos.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.valor)} r="3" fill="rgb(34 197 94)">
            <title>{`${p.rotulo}: ${p.valor.toLocaleString('pt-BR')} ${unidade}`}</title>
          </circle>
        ))}
        {/* datas: a primeira e a última */}
        <text x={x(0)} y={ALTURA - 6} fontSize="9" fill="rgb(161 161 170)" textAnchor="start">
          {primeiro.rotulo}
        </text>
        {pontos.length > 1 && (
          <text
            x={x(pontos.length - 1)}
            y={ALTURA - 6}
            fontSize="9"
            fill="rgb(161 161 170)"
            textAnchor="end"
          >
            {ultimo.rotulo}
          </text>
        )}
      </svg>

      {/* O mesmo gráfico, em números, para leitores de tela */}
      <table className="sr-only">
        <caption>{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">Dia</th>
            <th scope="col">Carga ({unidade})</th>
            <th scope="col">Detalhe</th>
          </tr>
        </thead>
        <tbody>
          {pontos.map((p, i) => (
            <tr key={i}>
              <td>{p.rotulo}</td>
              <td>{p.valor.toLocaleString('pt-BR')}</td>
              <td>{p.detalhe ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
