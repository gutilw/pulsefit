/**
 * Horário de funcionamento das unidades.
 * Dias no padrão ISO: 1 = segunda ... 7 = domingo. Horas "HH:MM" no horário de Brasília.
 */

export interface HorarioDoDia {
  diaDaSemana: number;
  abre: string;
  fecha: string;
}

export const NOMES_DOS_DIAS = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
] as const;

/** O dia da semana (1–7) e a hora "HH:MM" de um instante, no relógio de Brasília */
export function agoraEmBrasilia(agora: Date = new Date()) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(agora);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)!.value;
  const dia = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parte('weekday')) + 1;
  return { diaDaSemana: dia, hora: `${parte('hour')}:${parte('minute')}` };
}

/**
 * A unidade está aberta neste instante?
 * Aberta de `abre` (incluindo) até `fecha` (sem incluir): às 23:00 de quem fecha 23:00, já fechou.
 */
export function estaAberta(horarios: HorarioDoDia[], agora: Date = new Date()): boolean {
  const { diaDaSemana, hora } = agoraEmBrasilia(agora);
  const hoje = horarios.find((h) => h.diaDaSemana === diaDaSemana);
  return !!hoje && hoje.abre <= hora && hora < hoje.fecha;
}

/**
 * A semana em texto, juntando os dias seguidos com o mesmo horário:
 *   [seg–sex 06–23, sáb 08–18]  →  ["Segunda a Sexta: 06:00 às 23:00", "Sábado: 08:00 às 18:00", "Domingo: fechada"]
 */
export function resumirSemana(horarios: HorarioDoDia[]): string[] {
  const porDia = new Map(horarios.map((h) => [h.diaDaSemana, h]));
  const texto = (dia: number) => {
    const h = porDia.get(dia);
    return h ? `${h.abre} às ${h.fecha}` : 'fechada';
  };

  const linhas: string[] = [];
  let inicio = 1;
  for (let dia = 1; dia <= 7; dia++) {
    // Fecha o grupo quando o próximo dia tem horário diferente (ou acabou a semana)
    if (dia === 7 || texto(dia + 1) !== texto(dia)) {
      const nome =
        inicio === dia
          ? NOMES_DOS_DIAS[dia - 1]
          : `${NOMES_DOS_DIAS[inicio - 1]} a ${NOMES_DOS_DIAS[dia - 1]}`;
      linhas.push(`${nome}: ${texto(dia)}`);
      inicio = dia + 1;
    }
  }
  return linhas;
}

/** "01310200" → "01310-200" */
export const formatarCep = (cep: string) => `${cep.slice(0, 5)}-${cep.slice(5)}`;
