import { Injectable } from '@nestjs/common';
import type {
  CelulaDePico,
  Inadimplencia,
  ModalidadeProcurada,
  Ocupacao,
  OcupacaoItem,
  PeriodoQuery,
  Picos,
  PicosQuery,
} from '@pulsefit/contracts';
import { hojeEmBrasilia } from '@pulsefit/domain';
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

  /**
   * Ocupação: para cada aula que JÁ aconteceu no período, a fração ocupada (vagas ocupadas ÷
   * vagas); depois a MÉDIA dessas frações, por modalidade e por instrutor.
   * "::float" evita a divisão de inteiros (10 / 20 daria 0, e não 0,5).
   */
  async ocupacao({ dias }: PeriodoQuery): Promise<Ocupacao> {
    const desde = diasAtras(dias);
    const agora = new Date();
    const [porModalidade, porInstrutor] = await Promise.all([
      this.prisma.$queryRaw<OcupacaoItem[]>`
        SELECT m."id", m."nome",
               count(a."id")::int AS "aulas",
               round(avg(a."vagasOcupadas"::float / a."vagas")::numeric, 3)::float AS "ocupacaoMedia"
        FROM "Aula" a
        JOIN "Modalidade" m ON m."id" = a."modalidadeId"
        WHERE a."inicio" >= ${desde} AND a."inicio" < ${agora} AND a."canceladaEm" IS NULL
        GROUP BY m."id", m."nome"
        ORDER BY "ocupacaoMedia" DESC, m."nome"
      `,
      this.prisma.$queryRaw<OcupacaoItem[]>`
        SELECT i."id", i."nome",
               count(a."id")::int AS "aulas",
               round(avg(a."vagasOcupadas"::float / a."vagas")::numeric, 3)::float AS "ocupacaoMedia"
        FROM "Aula" a
        JOIN "Instrutor" i ON i."id" = a."instrutorId"
        WHERE a."inicio" >= ${desde} AND a."inicio" < ${agora} AND a."canceladaEm" IS NULL
        GROUP BY i."id", i."nome"
        ORDER BY "ocupacaoMedia" DESC, i."nome"
      `,
    ]);
    return { porModalidade, porInstrutor };
  }

  /**
   * Inadimplência: aqui não precisa de SQL à mão, o próprio Prisma sabe somar e contar.
   * - em aberto = mensalidades ABERTA que venceram ANTES de hoje (vencer hoje ainda não é atraso)
   * - % suspensos = alunos SUSPENSOS ÷ alunos com assinatura ATIVA ou SUSPENSA
   */
  async inadimplencia(): Promise<Inadimplencia> {
    const [vencidas, alunosComAssinatura, alunosSuspensos] = await Promise.all([
      this.prisma.mensalidade.aggregate({
        where: { status: 'ABERTA', vencimento: { lt: new Date(hojeEmBrasilia()) } },
        _sum: { valorOriginalCentavos: true },
        _count: true,
      }),
      this.prisma.aluno.count({
        where: { assinaturas: { some: { status: { in: ['ATIVA', 'SUSPENSA'] } } } },
      }),
      this.prisma.aluno.count({ where: { assinaturas: { some: { status: 'SUSPENSA' } } } }),
    ]);
    return {
      valorEmAbertoCentavos: vencidas._sum.valorOriginalCentavos ?? 0, // sem nenhuma, a soma é null
      mensalidadesVencidas: vencidas._count,
      alunosComAssinatura,
      alunosSuspensos,
      percentualSuspensos:
        alunosComAssinatura === 0
          ? 0
          : Math.round((alunosSuspensos / alunosComAssinatura) * 1000) / 10, // 1 casa decimal
    };
  }
}
