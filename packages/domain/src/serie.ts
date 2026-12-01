import { diaDaSemana, somarDias } from './datas.ts';

export interface EntradaSerie {
  diasDaSemana: number[]; // 0 = domingo ... 6 = sábado
  hora: string; // "19:00"
  de: string; // primeiro dia possível, "AAAA-MM-DD"
  ate: string; // último dia possível (inclusive), "AAAA-MM-DD"
}

export function gerarHorariosDaSerie(entrada: EntradaSerie): string[] {
  const horarios: string[] = [];
  let dia = entrada.de;

  // Enquanto o dia não passar do último dia...
  while (dia <= entrada.ate) {
    // ...se for um dos dias da semana pedidos, guarda o horário
    if (entrada.diasDaSemana.includes(diaDaSemana(dia))) {
      horarios.push(`${dia}T${entrada.hora}:00-03:00`);
    }
    // ...e vai para o dia seguinte
    dia = somarDias(dia, 1);
  }

  return horarios;
}
