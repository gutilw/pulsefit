/**
 * Prepara o banco SÓ DO TESTE E2E (pulsefit_e2e), do zero, antes de cada rodada:
 * 1. apaga e cria o banco
 * 2. aplica as migrations e roda o seed
 * 3. dá uma assinatura ATIVA ao aluno de exemplo (para ele poder reservar)
 *
 * O banco de desenvolvimento (pulsefit) não é tocado.
 * Roda de dentro de apps/api (é de lá que vêm o Prisma e o tsx).
 */
import { execSync } from 'node:child_process';

const urlE2e = process.env.DATABASE_URL;
if (!urlE2e?.includes('pulsefit_e2e')) {
  // Trava de segurança: este script APAGA o banco. Só roda no banco do E2E.
  throw new Error(`Recusei: o banco precisa ser o pulsefit_e2e, veio ${urlE2e}`);
}
const urlAdmin = new URL(urlE2e);
urlAdmin.pathname = '/postgres';

const { PrismaService } = await import('../api/src/prisma/prisma.service');

// 1. Banco novo
process.env.DATABASE_URL = urlAdmin.toString();
const admin = new PrismaService();
await admin.$executeRawUnsafe('DROP DATABASE IF EXISTS pulsefit_e2e WITH (FORCE)');
await admin.$executeRawUnsafe('CREATE DATABASE pulsefit_e2e');
await admin.$disconnect();

// 2. Tabelas e dados de exemplo
process.env.DATABASE_URL = urlE2e;
const rodar = (comando: string) =>
  execSync(comando, { stdio: 'inherit', env: { ...process.env, DATABASE_URL: urlE2e } });
rodar('pnpm exec prisma migrate deploy');
rodar('pnpm exec tsx prisma/seed.ts');

// 3. O aluno de exemplo com plano ativo
const db = new PrismaService();
const aluno = await db.aluno.findFirstOrThrow({
  where: { usuario: { email: 'aluno@pulsefit.dev' } },
});
const plano = await db.plano.findFirstOrThrow({ where: { nome: 'Black Anual' } });
const unidade = await db.unidade.findFirstOrThrow({ where: { nome: 'PulseFit Centro' } });
const hoje = new Date();
await db.assinatura.create({
  data: {
    alunoId: aluno.id,
    planoId: plano.id,
    unidadeId: unidade.id,
    formaPagamento: 'PIX',
    status: 'ATIVA',
    inicio: hoje,
    fim: new Date(hoje.getTime() + 365 * 24 * 60 * 60 * 1000),
  },
});
await db.$disconnect();
console.log('✅ Banco do E2E pronto (pulsefit_e2e)');
