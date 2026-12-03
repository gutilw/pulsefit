import type { CelulaDePico } from '@pulsefit/contracts';

const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

interface Props {
  celulas: CelulaDePico[];
  /** Primeira e última hora mostradas (a academia não abre de madrugada) */
  deHora?: number;
  ateHora?: number;
  titulo: string;
}

/**
 * 🟩 MAPA DE CALOR: dias da semana × horas. Quanto mais forte o verde, mais gente entrou.
 * É uma <table> de verdade: leitores de tela leem "Segunda, 18h: 52 entradas".
 */
export function MapaDeCalor({ celulas, deHora = 5, ateHora = 22, titulo }: Props) {
  const contagem = new Map(celulas.map((c) => [`${c.diaDaSemana}-${c.hora}`, c.checkins]));
  const maximo = Math.max(1, ...celulas.map((c) => c.checkins));
  const horas = Array.from({ length: ateHora - deHora + 1 }, (_, i) => deHora + i);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-xs">
        <caption className="mb-2 text-left text-sm text-zinc-400">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col" className="w-10 font-normal text-zinc-500">
              <span className="sr-only">Hora</span>
            </th>
            {DIAS.map((dia) => (
              <th key={dia} scope="col" className="font-semibold text-zinc-400">
                {dia}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {horas.map((hora) => (
            <tr key={hora}>
              <th scope="row" className="pr-1 text-right font-normal text-zinc-500">
                {hora}h
              </th>
              {DIAS.map((dia, i) => {
                const n = contagem.get(`${i + 1}-${hora}`) ?? 0;
                const forca = n / maximo; // 0 a 1
                return (
                  <td
                    key={dia}
                    title={`${dia}, ${hora}h: ${n} entradas`}
                    className="h-5 min-w-8 rounded-sm text-center"
                    style={{
                      backgroundColor:
                        n === 0 ? 'rgb(39 39 42)' : `rgba(34, 197, 94, ${0.15 + forca * 0.85})`,
                      color: forca > 0.55 ? '#052e16' : 'rgb(212 212 216)',
                    }}
                  >
                    <span className={n === 0 ? 'sr-only' : 'hidden sm:inline'}>{n}</span>
                    <span className="sr-only">{` entradas (${dia}, ${hora}h)`}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
