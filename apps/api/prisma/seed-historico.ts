/**
 * SEED DO HISTÓRICO: semanas de academia "de mentira", para os relatórios e gráficos terem o
 * que mostrar (picos de check-in, ocupação das aulas, fila, inadimplência e evolução de carga).
 *
 * Usa um "sorteio" com semente fixa: rodando de novo num banco zerado, sai tudo igual.
 * Só roda uma vez (se o aluno historico01@pulsefit.dev já existe, não faz nada).
 */
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../src/generated/prisma/client';
import type { PrismaService } from '../src/prisma/prisma.service';

const UM_MINUTO = 60_000;
const QUANTOS_ALUNOS = 20;
const DIAS_DE_CHECKIN = 56; // 8 semanas
const DIAS_DE_AULA = 28;

/** Gerador de números "aleatórios" com semente (mulberry32): sempre a mesma sequência */
function sorteador(semente: number) {
  let a = semente;
  const proximo = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    /** número entre 0 e 1 */
    proximo,
    /** inteiro entre min e max (incluindo os dois) */
    inteiro: (min: number, max: number) => min + Math.floor(proximo() * (max - min + 1)),
    /** `quantos` itens diferentes da lista */
    alguns: <T>(lista: T[], quantos: number) =>
      [...lista].sort(() => proximo() - 0.5).slice(0, quantos),
  };
}

/** Horário de Brasília → Date */
const em = (dia: string, hora: number, minuto = 0) =>
  new Date(`${dia}T${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}:00-03:00`);

/** 1 = segunda ... 7 = domingo */
const diaDaSemana = (dia: string) => {
  const n = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return n === 0 ? 7 : n;
};

/** Quantas entradas costumam acontecer naquela hora (antes do sorteio) */
function movimentoEsperado(dia: string, hora: number) {
  const d = diaDaSemana(dia);
  if (d === 7) return hora >= 9 && hora <= 11 ? 2 : 0; // domingo: só de manhã
  if (d === 6) return hora >= 8 && hora <= 12 ? 3 : hora <= 16 ? 1 : 0; // sábado
  if (hora >= 6 && hora <= 8) return 5; // pico da manhã
  if (hora >= 17 && hora <= 20) return 6; // pico da noite
  if (hora === 12 || hora === 13) return 3; // almoço
  if (hora >= 9 && hora <= 22) return 1;
  return 0;
}

export async function semearHistorico(db: PrismaService, senhaHash: string) {
  // Cada parte confere se já foi feita: dá para rodar de novo sem duplicar, e uma parte que
  // falhou numa rodada anterior é completada na próxima.
  const sorte = sorteador(42);
  const hoje = hojeEmBrasilia();
  const centro = await db.unidade.findFirstOrThrow({ where: { nome: 'PulseFit Centro' } });
  const black = await db.plano.findFirstOrThrow({ where: { nome: 'Black Anual' } });
  const basico = await db.plano.findFirstOrThrow({ where: { nome: 'Básico Mensal' } });
  const modalidade = async (nome: string) =>
    (await db.modalidade.findUniqueOrThrow({ where: { nome } })).id;
  const [yoga, spinning, funcional] = [
    await modalidade('Yoga'),
    await modalidade('Spinning'),
    await modalidade('Funcional'),
  ];

  // ── Mais um instrutor, para o relatório de ocupação comparar dois ──
  const exemplo = await db.instrutor.findFirstOrThrow({ where: { nome: 'Instrutor de Exemplo' } });
  const bruno =
    (await db.instrutor.findFirst({ where: { usuario: { email: 'instrutor2@pulsefit.dev' } } })) ??
    (await db.instrutor.create({
      data: {
        nome: 'Bruno Costa',
        cpf: '98765432100',
        cref: '000002-G/SP',
        usuario: { create: { email: 'instrutor2@pulsefit.dev', senhaHash, perfil: 'INSTRUTOR' } },
        modalidades: { connect: [{ id: spinning }, { id: funcional }] },
      },
    }));

  // ── 20 alunos com assinatura (3 suspensos por falta de pagamento) + 8 semanas de check-ins ──
  const jaExistem = await db.aluno.findMany({
    where: { usuario: { email: { startsWith: 'historico' } } },
    orderBy: { cpf: 'asc' },
    select: { id: true },
  });
  const alunos: string[] = jaExistem.map((a) => a.id);
  const criarAlunos = alunos.length === 0;
  for (let i = 1; criarAlunos && i <= QUANTOS_ALUNOS; i++) {
    const n = String(i).padStart(2, '0');
    const suspenso = i <= 3;
    const aluno = await db.aluno.create({
      data: {
        nome: `Aluno Histórico ${n}`,
        cpf: `900000000${n}`,
        nascimento: new Date(`19${80 + (i % 20)}-0${(i % 9) + 1}-15`),
        telefone: `119${String(80000000 + i)}`,
        usuario: { create: { email: `historico${n}@pulsefit.dev`, senhaHash, perfil: 'ALUNO' } },
        assinaturas: {
          create: {
            planoId: i % 3 === 0 ? basico.id : black.id,
            unidadeId: centro.id,
            formaPagamento: i % 2 === 0 ? 'PIX' : 'BOLETO',
            status: suspenso ? 'SUSPENSA' : 'ATIVA',
            inicio: new Date(somarDias(hoje, -120)),
            fim: new Date(somarDias(hoje, 245)),
          },
        },
      },
      include: { assinaturas: true },
    });
    alunos.push(aluno.id);

    // Os suspensos têm mensalidades vencidas e em aberto; o 4º está atrasado, mas ainda não suspenso
    const assinaturaId = aluno.assinaturas[0]!.id;
    const valor = i % 3 === 0 ? basico.valorMensalCentavos : black.valorMensalCentavos;
    const vencidas = suspenso ? [-42, -12] : i === 4 ? [-4] : [];
    for (const dias of vencidas) {
      await db.mensalidade.create({
        data: {
          assinaturaId,
          vencimento: new Date(somarDias(hoje, dias)),
          valorOriginalCentavos: valor,
        },
      });
    }
  }

  // ── Check-ins das últimas 8 semanas na unidade Centro (picos de manhã e à noite) ──
  const checkins = [];
  for (let d = 1; criarAlunos && d <= DIAS_DE_CHECKIN; d++) {
    const dia = somarDias(hoje, -d);
    for (let hora = 5; hora <= 22; hora++) {
      const quantos = Math.round(movimentoEsperado(dia, hora) * (0.5 + sorte.proximo()));
      for (let k = 0; k < quantos; k++) {
        const entrada = em(dia, hora, sorte.inteiro(0, 59));
        checkins.push({
          alunoId: alunos[sorte.inteiro(0, alunos.length - 1)]!,
          unidadeId: centro.id,
          entrada,
          saida: new Date(entrada.getTime() + sorte.inteiro(50, 100) * UM_MINUTO),
        });
      }
    }
  }
  await db.checkin.createMany({ data: checkins });

  // ── Aulas das últimas 4 semanas, com reservas (presenças, faltas e fila) ──
  const bikes = await db.sala.findFirstOrThrow({ where: { nome: 'Sala de Bikes' } });
  const multiuso = await db.sala.findFirstOrThrow({ where: { nome: 'Sala Multiuso' } });
  const grade = [
    // Yoga mais vazia, Spinning lotando (com fila), Funcional no meio
    {
      modalidadeId: yoga,
      instrutorId: exemplo.id,
      salaId: multiuso.id,
      hora: 7,
      min: 60,
      vagas: 15,
      ocupa: [0.3, 0.7],
    },
    {
      modalidadeId: spinning,
      instrutorId: bruno.id,
      salaId: bikes.id,
      hora: 19,
      min: 50,
      vagas: 16,
      ocupa: [0.85, 1.2],
    },
    {
      modalidadeId: funcional,
      instrutorId: exemplo.id,
      salaId: multiuso.id,
      hora: 20,
      min: 45,
      vagas: 10,
      ocupa: [0.5, 0.9],
    },
  ];
  const reservas: Prisma.ReservaCreateManyInput[] = [];
  // Já tem reservas de aulas passadas dos alunos do histórico? Então esta parte já foi feita.
  const aulasJaFeitas = await db.reserva.count({ where: { alunoId: { in: alunos } } });
  for (let d = 1; aulasJaFeitas === 0 && d <= DIAS_DE_AULA; d++) {
    const dia = somarDias(hoje, -d);
    if (diaDaSemana(dia) === 7) continue; // domingo sem aula
    for (const g of grade) {
      const inicio = em(dia, g.hora);
      const fim = new Date(inicio.getTime() + g.min * UM_MINUTO);
      const fracao = g.ocupa[0]! + sorte.proximo() * (g.ocupa[1]! - g.ocupa[0]!);
      const ocupadas = Math.min(g.vagas, Math.round(g.vagas * fracao));
      // Num banco que já tinha aulas, a sala ou o instrutor podem estar ocupados neste horário
      // (o banco não deixa duas aulas ao mesmo tempo): aí este horário fica de fora.
      const ocupado = await db.aula.count({
        where: {
          OR: [{ salaId: g.salaId }, { instrutorId: g.instrutorId }],
          canceladaEm: null,
          inicio: { lt: fim },
          fim: { gt: inicio },
        },
      });
      if (ocupado > 0) continue;
      const aula = await db.aula.create({
        data: {
          modalidadeId: g.modalidadeId,
          instrutorId: g.instrutorId,
          salaId: g.salaId,
          inicio,
          fim,
          vagas: g.vagas,
          vagasOcupadas: ocupadas,
        },
      });
      const escolhidos = sorte.alguns(alunos, Math.min(alunos.length, ocupadas + 3));
      escolhidos.forEach((alunoId, i) => {
        const naFila = i >= ocupadas;
        // a fila só existe quando a aula lotou
        if (naFila && ocupadas < g.vagas) return;
        reservas.push({
          aulaId: aula.id,
          alunoId,
          status: naFila ? 'ESPERA' : sorte.proximo() < 0.85 ? 'PRESENTE' : 'FALTA',
          criadoEm: new Date(inicio.getTime() - sorte.inteiro(2, 72) * 60 * UM_MINUTO),
        });
      });
    }
  }
  await db.reserva.createMany({ data: reservas });

  // ── Treinos do aluno de exemplo: 2 por semana, com a carga subindo aos poucos ──
  const aluno = await db.aluno.findFirstOrThrow({
    where: { usuario: { email: 'aluno@pulsefit.dev' } },
  });
  const versao = await db.fichaVersao.findFirst({
    where: { ficha: { alunoId: aluno.id }, numero: 1 },
    include: { itens: { include: { exercicio: true }, orderBy: { ordem: 'asc' } } },
  });
  // Só se o aluno ainda não tem o histórico de treinos (os 14 treinos do seed)
  const treinosAntigos = await db.execucaoTreino.count({
    where: { alunoId: aluno.id, feitoEm: { lt: new Date(somarDias(hoje, -7)) } },
  });
  if (versao && treinosAntigos === 0) {
    const inicial: Record<string, number> = {
      'Supino reto': 32.5,
      'Crucifixo com halteres': 8,
      'Desenvolvimento com halteres': 10,
      'Tríceps na polia': 17.5,
    };
    let treinos = 0;
    for (let d = 49; d >= 1; d--) {
      const dia = somarDias(hoje, -d);
      if (![1, 4].includes(diaDaSemana(dia))) continue; // segunda e quinta
      treinos++;
      const series = [];
      for (const item of versao.itens) {
        const base = inicial[item.exercicio.nome];
        if (base === undefined) continue;
        // +2,5% por treino, arredondado para o anilha mais próximo (0,5 kg)
        const carga = Math.round(base * (1 + 0.025 * treinos) * 2) / 2;
        for (let numero = 1; numero <= item.series; numero++) {
          series.push({
            itemId: item.id,
            numero,
            repeticoes: Math.max(6, item.repeticoes - sorte.inteiro(0, numero)),
            cargaKg: numero === item.series ? carga : Math.max(0, carga - 2.5),
          });
        }
      }
      await db.execucaoTreino.create({
        data: {
          clientId: randomUUID(),
          alunoId: aluno.id,
          versaoId: versao.id,
          feitoEm: em(dia, 19, sorte.inteiro(0, 40)),
          series: { create: series },
        },
      });
    }
  }

  console.log(
    `   histórico: ${QUANTOS_ALUNOS} alunos, ${checkins.length} check-ins, ` +
      `${reservas.length} reservas em aulas passadas, treinos do aluno de exemplo`,
  );
}
