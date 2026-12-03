import { Injectable } from '@nestjs/common';
import type {
  CelulaDePico,
  ModalidadeProcurada,
  PeriodoQuery,
  Picos,
  PicosQuery,
} from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/** "N dias atrás", a partir de agora */
const diasAtras = (dias: number) => new Date(Date.now() - dias * UM_DIA_MS);

/**
 * 📊 RELATÓRIOS DO ADMIN.
 * Aqui o trabalho pesado é do BANCO: ele agrupa e conta milhares de linhas muito mais rápido
 * do que trazer tudo para o servidor e contar em JavaScript. Por isso usamos SQL direto
 * ($queryRaw) com GROUP BY e count(*).
 */
@Injectable()
export class RelatoriosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Horários de pico: quantas entradas (check-ins) por dia da semana × hora.
   * "AT TIME ZONE 'America/Sao_Paulo'" converte para o horário de Brasília ANTES de
   * pegar o dia e a hora (senão um check-in às 23h30 cairia no dia seguinte, em UTC).
   */
  async picos({ unidadeId, semanas }: PicosQuery): Promise<Picos> {
    const celulas = await this.prisma.$queryRaw<CelulaDePico[]>`
      SELECT
        extract(isodow FROM c."entrada" AT TIME ZONE 'America/Sao_Paulo')::int AS "diaDaSemana",
        extract(hour   FROM c."entrada" AT TIME ZONE 'America/Sao_Paulo')::int AS "hora",
        count(*)::int AS "checkins"
      FROM "Checkin" c
      WHERE c."unidadeId" = ${unidadeId}::uuid
        AND c."entrada" >= ${diasAtras(semanas * 7)}
      GROUP BY 1, 2
      ORDER BY 1, 2
    `;
    return { unidadeId, semanas, celulas };
  }

  /**
   * Modalidades mais procuradas: reservas (com vaga ou na fila) das aulas do período.
   * LEFT JOIN: modalidades sem nenhuma reserva aparecem com zero (em vez de sumirem).
   * FILTER: conta só as linhas que passam na condição, numa consulta só.
   */
  modalidades({ dias }: PeriodoQuery): Promise<ModalidadeProcurada[]> {
    return this.prisma.$queryRaw<ModalidadeProcurada[]>`
      SELECT
        m."id" AS "modalidadeId",
        m."nome",
        (count(r."id") FILTER (WHERE r."status" <> 'CANCELADA'))::int AS "reservas",
        (count(r."id") FILTER (WHERE r."status" = 'ESPERA'))::int AS "naFila"
      FROM "Modalidade" m
      LEFT JOIN "Aula" a
        ON a."modalidadeId" = m."id"
       AND a."inicio" >= ${diasAtras(dias)}
       AND a."canceladaEm" IS NULL
      LEFT JOIN "Reserva" r ON r."aulaId" = a."id"
      GROUP BY m."id", m."nome"
      ORDER BY "reservas" DESC, m."nome"
    `;
  }
}
