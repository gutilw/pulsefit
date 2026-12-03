/**
 * SEED: enche o banco de desenvolvimento com dados de exemplo.
 * Rode com: pnpm db:seed   (pode rodar várias vezes, não duplica nada)
 */
import '../src/env';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { conferirSenha, gerarHashSenha } from '../src/auth/senha';
import { PrismaService } from '../src/prisma/prisma.service';
import { semearHistorico } from './seed-historico';

const SENHA_PADRAO = 'pulsefit123';

const usuarios = [
  { email: 'admin@pulsefit.dev', perfil: 'ADMIN' },
  { email: 'recepcao@pulsefit.dev', perfil: 'RECEPCAO' },
  { email: 'instrutor@pulsefit.dev', perfil: 'INSTRUTOR' },
  { email: 'aluno@pulsefit.dev', perfil: 'ALUNO' },
] as const;

const planos = [
  {
    nome: 'Básico Mensal',
    valorMensalCentavos: 9990,
    duracaoMeses: 1,
    limiteAulasSemana: 3,
    acessoTodasUnidades: false,
  },
  {
    nome: 'Plus Semestral',
    valorMensalCentavos: 12990,
    duracaoMeses: 6,
    limiteAulasSemana: 5,
    acessoTodasUnidades: true,
  },
  {
    nome: 'Black Anual',
    valorMensalCentavos: 14990,
    duracaoMeses: 12,
    limiteAulasSemana: null,
    acessoTodasUnidades: true,
  },
];

const unidades = [
  { nome: 'PulseFit Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
  { nome: 'PulseFit Savassi', cidade: 'Belo Horizonte', estado: 'MG', capacidadeMaxima: 80 },
  { nome: 'PulseFit Batel', cidade: 'Curitiba', estado: 'PR', capacidadeMaxima: 100 },
];

async function main() {
  const db = new PrismaService();
  try {
    for (const u of usuarios) {
      const existente = await db.usuario.findUnique({ where: { email: u.email } });
      if (existente && (await conferirSenha(SENHA_PADRAO, existente.senhaHash))) continue;
      const senhaHash = await gerarHashSenha(SENHA_PADRAO);
      await db.usuario.upsert({
        where: { email: u.email },
        update: { senhaHash, perfil: u.perfil },
        create: { ...u, senhaHash },
      });
    }

    for (const p of planos) {
      if (!(await db.plano.findFirst({ where: { nome: p.nome } })))
        await db.plano.create({ data: p });
    }

    for (const un of unidades) {
      if (!(await db.unidade.findFirst({ where: { nome: un.nome } })))
        await db.unidade.create({ data: un });
    }

    // Endereço e horário de funcionamento de cada unidade (só se ainda não tiver)
    const detalhes = [
      {
        nome: 'PulseFit Centro',
        endereco: {
          logradouro: 'Avenida Paulista',
          numero: '1500',
          bairro: 'Bela Vista',
          cep: '01310200',
        },
      },
      {
        nome: 'PulseFit Savassi',
        endereco: {
          logradouro: 'Rua Pernambuco',
          numero: '1000',
          complemento: 'Loja 2',
          bairro: 'Savassi',
          cep: '30130151',
        },
      },
      {
        nome: 'PulseFit Batel',
        endereco: {
          logradouro: 'Avenida do Batel',
          numero: '1868',
          bairro: 'Batel',
          cep: '80420090',
        },
      },
    ];
    for (const d of detalhes) {
      const unidade = await db.unidade.findFirstOrThrow({
        where: { nome: d.nome },
        include: { endereco: true, horarios: true },
      });
      if (!unidade.endereco) {
        await db.endereco.create({ data: { unidadeId: unidade.id, ...d.endereco } });
      }
      if (unidade.horarios.length === 0) {
        await db.horarioFuncionamento.createMany({
          data: [
            // segunda a sexta 6h–23h, sábado 8h–18h, domingo 8h–14h
            ...[1, 2, 3, 4, 5].map((dia) => ({ diaDaSemana: dia, abre: '06:00', fecha: '23:00' })),
            { diaDaSemana: 6, abre: '08:00', fecha: '18:00' },
            { diaDaSemana: 7, abre: '08:00', fecha: '14:00' },
          ].map((h) => ({ ...h, unidadeId: unidade.id })),
        });
      }
    }

    // Taxa de matrícula do desafio: R$ 99,90 (reajustes futuros = novas linhas com outra data)
    await db.configValor.upsert({
      where: {
        chave_vigenteDesde: { chave: 'TAXA_MATRICULA', vigenteDesde: new Date('2026-01-01') },
      },
      update: {},
      create: {
        chave: 'TAXA_MATRICULA',
        valorCentavos: 9990,
        vigenteDesde: new Date('2026-01-01'),
      },
    });

    // Ficha do aluno de exemplo (o login sozinho não basta para contratar plano)
    const loginAluno = await db.usuario.findUniqueOrThrow({
      where: { email: 'aluno@pulsefit.dev' },
    });
    await db.aluno.upsert({
      where: { usuarioId: loginAluno.id },
      update: {},
      create: {
        usuarioId: loginAluno.id,
        nome: 'Aluno de Exemplo',
        cpf: '52998224725',
        nascimento: new Date('1995-04-12'),
        telefone: '11987654321',
      },
    });

    // Modalidades
    const modalidades = [
      { nome: 'Spinning', nivel: 'INTERMEDIARIO', descricao: 'Bike indoor com música' },
      { nome: 'Yoga', nivel: 'INICIANTE', descricao: 'Respiração, força e alongamento' },
      { nome: 'Funcional', nivel: 'AVANCADO', descricao: 'Circuito de alta intensidade' },
    ] as const;
    for (const m of modalidades) {
      await db.modalidade.upsert({ where: { nome: m.nome }, update: {}, create: m });
    }
    const todasModalidades = await db.modalidade.findMany();

    // Ficha do instrutor de exemplo, que dá todas as modalidades
    const loginInstrutor = await db.usuario.findUniqueOrThrow({
      where: { email: 'instrutor@pulsefit.dev' },
    });
    const instrutor = await db.instrutor.upsert({
      where: { usuarioId: loginInstrutor.id },
      update: {},
      create: {
        usuarioId: loginInstrutor.id,
        nome: 'Instrutor de Exemplo',
        cpf: '11144477735',
        cref: '000001-G/SP',
        modalidades: { connect: todasModalidades.map((m) => ({ id: m.id })) },
      },
    });

    // Salas da unidade Centro
    const centro = await db.unidade.findFirstOrThrow({ where: { nome: 'PulseFit Centro' } });
    for (const s of [
      { nome: 'Sala de Bikes', capacidade: 20 },
      { nome: 'Sala Multiuso', capacidade: 15 },
    ]) {
      await db.sala.upsert({
        where: { unidadeId_nome: { unidadeId: centro.id, nome: s.nome } },
        update: {},
        create: { unidadeId: centro.id, ...s },
      });
    }

    // Aulas dos próximos 7 dias (só cria se ainda não houver aulas futuras)
    const aulasFuturas = await db.aula.count({ where: { inicio: { gt: new Date() } } });
    if (aulasFuturas === 0) {
      const bikes = await db.sala.findFirstOrThrow({ where: { nome: 'Sala de Bikes' } });
      const multiuso = await db.sala.findFirstOrThrow({ where: { nome: 'Sala Multiuso' } });
      const id = (nome: string) => todasModalidades.find((m) => m.nome === nome)!.id;
      const hoje = hojeEmBrasilia();
      for (let d = 1; d <= 7; d++) {
        const dia = somarDias(hoje, d);
        const aulasDoDia = [
          { modalidade: 'Yoga', salaId: multiuso.id, hora: '07:00', min: 60, vagas: 15 },
          { modalidade: 'Spinning', salaId: bikes.id, hora: '19:00', min: 50, vagas: 20 },
          { modalidade: 'Funcional', salaId: multiuso.id, hora: '20:00', min: 45, vagas: 2 },
        ];
        for (const a of aulasDoDia) {
          const inicio = new Date(`${dia}T${a.hora}:00-03:00`);
          await db.aula.create({
            data: {
              modalidadeId: id(a.modalidade),
              instrutorId: instrutor.id,
              salaId: a.salaId,
              inicio,
              fim: new Date(inicio.getTime() + a.min * 60_000),
              vagas: a.vagas,
            },
          });
        }
      }
    }

    // Catálogo de exercícios
    const exercicios = [
      { nome: 'Supino reto', grupoMuscular: 'Peito' },
      { nome: 'Crucifixo com halteres', grupoMuscular: 'Peito' },
      { nome: 'Puxada frontal', grupoMuscular: 'Costas' },
      { nome: 'Remada baixa', grupoMuscular: 'Costas' },
      { nome: 'Agachamento livre', grupoMuscular: 'Pernas' },
      { nome: 'Leg press 45°', grupoMuscular: 'Pernas' },
      { nome: 'Cadeira extensora', grupoMuscular: 'Pernas' },
      { nome: 'Desenvolvimento com halteres', grupoMuscular: 'Ombros' },
      { nome: 'Rosca direta', grupoMuscular: 'Bíceps' },
      { nome: 'Tríceps na polia', grupoMuscular: 'Tríceps' },
      { nome: 'Prancha', grupoMuscular: 'Abdômen' },
    ];
    for (const e of exercicios) {
      await db.exercicio.upsert({ where: { nome: e.nome }, update: {}, create: e });
    }

    // Uma ficha de exemplo para o aluno (só se ele ainda não tiver nenhuma)
    const aluno = await db.aluno.findUniqueOrThrow({ where: { usuarioId: loginAluno.id } });
    if ((await db.fichaTreino.count({ where: { alunoId: aluno.id } })) === 0) {
      const ex = async (nome: string) =>
        (await db.exercicio.findUniqueOrThrow({ where: { nome } })).id;
      await db.fichaTreino.create({
        data: {
          alunoId: aluno.id,
          instrutorId: instrutor.id,
          nome: 'Treino A — Peito, ombros e tríceps',
          versoes: {
            create: {
              numero: 1,
              validaAte: new Date(somarDias(hojeEmBrasilia(), 60)),
              observacoes: 'Aqueça 5 minutos na esteira antes de começar.',
              itens: {
                create: [
                  {
                    ordem: 1,
                    exercicioId: await ex('Supino reto'),
                    series: 3,
                    repeticoes: 10,
                    cargaKg: 40,
                    descansoSegundos: 90,
                  },
                  {
                    ordem: 2,
                    exercicioId: await ex('Crucifixo com halteres'),
                    series: 3,
                    repeticoes: 12,
                    cargaKg: 12,
                    descansoSegundos: 60,
                  },
                  {
                    ordem: 3,
                    exercicioId: await ex('Desenvolvimento com halteres'),
                    series: 3,
                    repeticoes: 10,
                    cargaKg: 14,
                    descansoSegundos: 60,
                  },
                  {
                    ordem: 4,
                    exercicioId: await ex('Tríceps na polia'),
                    series: 3,
                    repeticoes: 12,
                    cargaKg: 25,
                    descansoSegundos: 60,
                    observacoes: 'Cotovelos colados ao corpo',
                  },
                  {
                    ordem: 5,
                    exercicioId: await ex('Prancha'),
                    series: 3,
                    repeticoes: 1,
                    descansoSegundos: 45,
                    observacoes: '1 repetição = 40 segundos',
                  },
                ],
              },
            },
          },
        },
      });
    }

    // Semanas de histórico para os relatórios e gráficos (só na primeira vez)
    await semearHistorico(db, await gerarHashSenha(SENHA_PADRAO));

    console.log('🌱 Seed pronto!');
    console.log(`   ${await db.usuario.count()} usuários (senha de todos: ${SENHA_PADRAO})`);
    console.log(`   ${await db.plano.count()} planos`);
    console.log(`   ${await db.unidade.count()} unidades`);
    console.log(`   ${await db.modalidade.count()} modalidades, ${await db.sala.count()} salas`);
    console.log(
      `   ${await db.aula.count({ where: { inicio: { gt: new Date() } } })} aulas futuras`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
