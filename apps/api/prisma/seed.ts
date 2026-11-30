/**
 * SEED: enche o banco de desenvolvimento com dados de exemplo.
 * Rode com: pnpm db:seed   (pode rodar várias vezes, não duplica nada)
 */
import '../src/env';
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

    console.log('🌱 Seed pronto!');
    console.log(`   ${await db.usuario.count()} usuários (senha de todos: ${SENHA_PADRAO})`);
    console.log(`   ${await db.plano.count()} planos`);
    console.log(`   ${await db.unidade.count()} unidades`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
