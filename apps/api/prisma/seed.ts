/**
 * SEED: enche o banco de desenvolvimento com dados de exemplo.
 * Rode com: pnpm db:seed   (pode rodar várias vezes, não duplica nada)
 */
import '../src/env';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { conferirSenha, gerarHashSenha } from '../src/auth/senha';
import { PrismaService } from '../src/prisma/prisma.service';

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
